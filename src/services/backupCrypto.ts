import type { BackupSnapshot, BackupTablesMap } from '../types/agri';
import { BACKUP_TABLES, SEQUENCE_TABLES, exportFullDatabaseSnapshot } from '../db/agriDb';
import { MAX_IMAGE_BYTES, base64ToBytes, bytesToBase64, decodeBeneficiaries } from '../data/fieldSpec';

export const MAX_BACKUP_PAYLOAD = 36 * 1024 * 1024;
export const MAX_BACKUP_FILE = MAX_BACKUP_PAYLOAD + 84;
const MAX_RAW_BYTES = 24 * 1024 * 1024;
const MAX_BACKUP_ROWS = 50_000;
const MAGIC = new TextEncoder().encode('AGRIBK01');

export class BackupError extends Error {
  readonly code: 'WRONG_PASSWORD' | 'INVALID_BACKUP' | 'BACKUP_TOO_LARGE' | 'INTEGRITY_ERROR' | 'UNSUPPORTED';
  constructor(
    code: 'WRONG_PASSWORD' | 'INVALID_BACKUP' | 'BACKUP_TOO_LARGE' | 'INTEGRITY_ERROR' | 'UNSUPPORTED',
    message: string,
  ) {
    super(message);
    this.code = code;
  }
}

async function deriveAesKey(password: string, salt: Uint8Array, usages: KeyUsage[]): Promise<CryptoKey> {
  if (!globalThis.crypto?.subtle) {
    throw new BackupError('UNSUPPORTED', 'المتصفح لا يدعم واجهة التشفير الآمنة (WebCrypto).');
  }
  if (password.length < 12 || password.length > 128) {
    throw new BackupError('WRONG_PASSWORD', 'طول عبارة المرور يجب أن يكون من 12 إلى 128 حرفًا.');
  }
  const passBytes = new TextEncoder().encode(password);
  const baseKey = await crypto.subtle.importKey('raw', passBytes, 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as Uint8Array<ArrayBuffer>,
      iterations: 600_000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usages,
  );
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function encryptBackupBytes(payload: Uint8Array, password: string): Promise<Uint8Array> {
  if (payload.length === 0 || payload.length > MAX_BACKUP_PAYLOAD) {
    throw new BackupError('BACKUP_TOO_LARGE', 'حجم بيانات النسخة الاحتياطية يتجاوز الحد المسموح (36 MiB).');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const header = new Uint8Array(36);
  header.set(MAGIC, 0);
  header.set(salt, 8);
  header.set(nonce, 24);

  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', payload as Uint8Array<ArrayBuffer>));
  const plain = new Uint8Array(32 + payload.length);
  plain.set(hash, 0);
  plain.set(payload, 32);

  try {
    const key = await deriveAesKey(password, salt, ['encrypt']);
    const cipherBuf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: nonce as Uint8Array<ArrayBuffer>, additionalData: header as Uint8Array<ArrayBuffer>, tagLength: 128 },
      key,
      plain as Uint8Array<ArrayBuffer>,
    );
    const cipher = new Uint8Array(cipherBuf);
    const out = new Uint8Array(36 + cipher.length);
    out.set(header, 0);
    out.set(cipher, 36);
    return out;
  } finally {
    plain.fill(0);
  }
}

export async function decryptBackupBytes(file: Uint8Array, password: string): Promise<Uint8Array> {
  if (file.length > MAX_BACKUP_FILE) {
    throw new BackupError('BACKUP_TOO_LARGE', 'حجم ملف النسخة الاحتياطية يتجاوز الحد الأقصى المسموح (36 MiB).');
  }
  if (file.length < 85 || !bytesEqual(file.subarray(0, 8), MAGIC)) {
    throw new BackupError('INVALID_BACKUP', 'الملف المختار ليس نسخة احتياطية صالحة لهذا التطبيق (.agribak).');
  }
  const header = file.subarray(0, 36);
  const salt = file.subarray(8, 24);
  const nonce = file.subarray(24, 36);
  const ciphertext = file.subarray(36);

  const key = await deriveAesKey(password, salt, ['decrypt']);
  let plain: Uint8Array;
  try {
    const buf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: nonce as Uint8Array<ArrayBuffer>, additionalData: header as Uint8Array<ArrayBuffer>, tagLength: 128 },
      key,
      ciphertext as Uint8Array<ArrayBuffer>,
    );
    plain = new Uint8Array(buf);
  } catch {
    throw new BackupError('WRONG_PASSWORD', 'كلمة مرور النسخة الاحتياطية غير صحيحة أو أن الملف تالف. لم تُنفذ أي استعادة.');
  }

  try {
    if (plain.length < 33 || plain.length > MAX_BACKUP_PAYLOAD + 32) {
      throw new BackupError('INVALID_BACKUP', 'بنية الملف الداخلي غير صالحة.');
    }
    const expectedHash = plain.subarray(0, 32);
    const payload = plain.subarray(32).slice();
    const actualHash = new Uint8Array(await crypto.subtle.digest('SHA-256', payload as Uint8Array<ArrayBuffer>));
    if (!bytesEqual(expectedHash, actualHash)) {
      payload.fill(0);
      throw new BackupError('INTEGRITY_ERROR', 'فشل التحقق من سلامة بصمة النسخة الاحتياطية (SHA-256).');
    }
    return payload;
  } finally {
    plain.fill(0);
  }
}

function serializeValue(v: unknown): unknown {
  if (v instanceof Uint8Array) {
    return v.length === 0 ? null : { blob: bytesToBase64(v) };
  }
  return v;
}

export async function createEncryptedBackupPayload(): Promise<Uint8Array> {
  const snap = await exportFullDatabaseSnapshot();
  const serialTables: Record<string, unknown[]> = {};
  for (const table of BACKUP_TABLES) {
    serialTables[table] = (snap.tables[table] as unknown as Array<Record<string, unknown>>).map((row) => {
      const copy: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(row)) {
        copy[k] = serializeValue(v);
      }
      return copy;
    });
  }
  const encoded = new TextEncoder().encode(
    JSON.stringify({
      format: 1,
      schema: 1,
      createdAt: snap.createdAt,
      tables: serialTables,
      sequences: snap.sequences,
    }),
  );
  if (encoded.length > MAX_BACKUP_PAYLOAD) {
    throw new BackupError('BACKUP_TOO_LARGE', 'حجم النسخة يتجاوز الحد الأقصى الحالي.');
  }
  return encoded;
}

const BLOB_COLUMNS = new Set(['left_logo', 'center_logo', 'right_logo', 'content']);
const NULLABLE_LOGOS = new Set(['left_logo', 'center_logo', 'right_logo']);

export function decodeAndValidateBackupPayload(payloadBytes: Uint8Array): BackupSnapshot {
  if (payloadBytes.length === 0 || payloadBytes.length > MAX_BACKUP_PAYLOAD) {
    throw new BackupError('BACKUP_TOO_LARGE', 'حجم النسخة غير مدعوم.');
  }
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder().decode(payloadBytes));
  } catch {
    throw new BackupError('INVALID_BACKUP', 'صيغة JSON في النسخة الاحتياطية غير صالحة.');
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new BackupError('INVALID_BACKUP', 'بنية النسخة غير مدعومة.');
  }
  const obj = raw as Record<string, unknown>;
  if (
    obj.format !== 1 ||
    obj.schema !== 1 ||
    typeof obj.createdAt !== 'string' ||
    Number.isNaN(Date.parse(obj.createdAt)) ||
    !obj.tables ||
    typeof obj.tables !== 'object' ||
    !obj.sequences ||
    typeof obj.sequences !== 'object'
  ) {
    throw new BackupError('INVALID_BACKUP', 'صيغة النسخة أو رقم الإصدار غير مدعوم.');
  }

  const rawTables = obj.tables as Record<string, unknown>;
  for (const tbl of BACKUP_TABLES) {
    if (!Array.isArray(rawTables[tbl])) {
      throw new BackupError('INVALID_BACKUP', `جدول النسخة غير مطابق: ${tbl}`);
    }
  }

  let totalRows = 0;
  let rawSize = 0;
  const decodedTables: Record<string, Record<string, unknown>[]> = {};

  for (const tbl of BACKUP_TABLES) {
    const list = rawTables[tbl] as unknown[];
    totalRows += list.length;
    if (totalRows > MAX_BACKUP_ROWS) {
      throw new BackupError('BACKUP_TOO_LARGE', 'عدد السجلات يتجاوز الحد المسموح (50,000 سجل).');
    }
    const outRows: Record<string, unknown>[] = [];
    for (const item of list) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new BackupError('INVALID_BACKUP', 'أحد صفوف النسخة غير صالح.');
      }
      const row = item as Record<string, unknown>;
      const converted: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(row)) {
        if (v == null) {
          converted[k] = null;
          continue;
        }
        if (BLOB_COLUMNS.has(k) && typeof v === 'object' && !Array.isArray(v) && typeof (v as { blob?: unknown }).blob === 'string') {
          const decodedBytes = base64ToBytes((v as { blob: string }).blob);
          if (decodedBytes.length === 0 && NULLABLE_LOGOS.has(k)) {
            converted[k] = null;
          } else {
            if (decodedBytes.length === 0 || decodedBytes.length > MAX_IMAGE_BYTES) {
              throw new BackupError('INVALID_BACKUP', 'حجم مرفق في النسخة غير مدعوم.');
            }
            rawSize += decodedBytes.length;
            converted[k] = decodedBytes;
          }
          continue;
        }
        if (typeof v === 'string') {
          rawSize += v.length * 2;
          converted[k] = v;
        } else if (typeof v === 'number' && Number.isFinite(v)) {
          rawSize += 8;
          converted[k] = v;
        } else {
          throw new BackupError('INVALID_BACKUP', `نوع حقل غير مدعوم في ${tbl}.${k}`);
        }
      }
      if (tbl === 'technical_reports') {
        decodeBeneficiaries(converted.beneficiaries_json);
      }
      if (rawSize > MAX_RAW_BYTES) {
        throw new BackupError('BACKUP_TOO_LARGE', 'حجم البيانات الخام يتجاوز الحد الأقصى (24 MiB).');
      }
      outRows.push(converted);
    }
    decodedTables[tbl] = outRows;
  }

  // Validate office_settings singleton
  const officeRows = decodedTables.office_settings;
  if (officeRows.length !== 1 || officeRows[0].id !== 1) {
    throw new BackupError('INVALID_BACKUP', 'إعدادات المكتب في النسخة غير صالحة.');
  }

  // Validate foreign key relationships (matching SQLite preflight checks)
  const locationIds = new Set(decodedTables.locations.map((r) => r.id));
  const farmerIds = new Set(decodedTables.farmers.map((r) => r.id));
  const surveyIds = new Set(decodedTables.surveys.map((r) => r.id));
  const reportIds = new Set(decodedTables.technical_reports.map((r) => r.id));

  for (const f of decodedTables.farmers) {
    if (f.location_id != null && !locationIds.has(f.location_id)) {
      throw new BackupError('INTEGRITY_ERROR', 'خطأ ربط مرجعي في سجل المزارعين (FOREIGN_KEY).');
    }
  }
  for (const s of decodedTables.surveys) {
    if ((s.farmer_id != null && !farmerIds.has(s.farmer_id)) || (s.location_id != null && !locationIds.has(s.location_id))) {
      throw new BackupError('INTEGRITY_ERROR', 'خطأ ربط مرجعي في جدول الاستمارات (FOREIGN_KEY).');
    }
  }
  for (const child of ['crops', 'livestock', 'beekeeping', 'fruits', 'challenges'] as const) {
    for (const r of decodedTables[child]) {
      if (!surveyIds.has(r.survey_id)) {
        throw new BackupError('INTEGRITY_ERROR', `خطأ ربط مرجعي في جدول ${child} (FOREIGN_KEY).`);
      }
    }
  }
  for (const r of decodedTables.technical_reports) {
    if (r.location_id != null && !locationIds.has(r.location_id)) {
      throw new BackupError('INTEGRITY_ERROR', 'خطأ ربط مرجعي في التقارير الفنية (FOREIGN_KEY).');
    }
  }
  for (const a of decodedTables.report_attachments) {
    if (!reportIds.has(a.report_id)) {
      throw new BackupError('INTEGRITY_ERROR', 'خطأ ربط مرجعي في مرفقات التقارير (FOREIGN_KEY).');
    }
  }

  const seqObj = obj.sequences as Record<string, unknown>;
  const sequences: Record<string, number> = {};
  for (const [k, v] of Object.entries(seqObj)) {
    if (!SEQUENCE_TABLES.includes(k as (typeof SEQUENCE_TABLES)[number]) || typeof v !== 'number' || !Number.isInteger(v) || v < 0) {
      throw new BackupError('INVALID_BACKUP', 'جدول تسلسل الأرقام غير صالح.');
    }
    sequences[k] = v;
  }
  for (const t of SEQUENCE_TABLES) {
    for (const r of decodedTables[t]) {
      const id = r.id;
      if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0 || id > (sequences[t] ?? 0)) {
        throw new BackupError('INVALID_BACKUP', `تسلسل السجلات غير مطابق لجدول ${t}.`);
      }
    }
  }

  return {
    createdAt: obj.createdAt,
    tables: decodedTables as unknown as BackupTablesMap,
    sequences,
  };
}
