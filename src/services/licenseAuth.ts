// Local Ed25519 License Verification & PBKDF2-SHA256 Passcode Authentication
// Verifies AGRI1 tokens issued exclusively by the owner's external license-admin tool.

import { verifyAsync as nobleVerifyEd25519 } from '@noble/ed25519';

export const LICENSE_APP_ID = 'org.example.agriculture_field';

// Pinned Ed25519 public key (non-secret verification key from agriculture-owner-encrypted.json / GitHub variable)
export const DEFAULT_OWNER_PUBLIC_KEY = '9uAjrqQZC_IxJ0cC4qefFt6T-IBm8iXQt1aMEcOABQM';

const AUTH_DB_NAME = 'agriculture_auth_v1';
const AUTH_DB_VERSION = 1;
const STORE_NAME = 'auth_store';

const KEY_DEVICE_CODE = 'device_code';
const KEY_LICENSE_TOKEN = 'license_token';
const KEY_PASSCODE_RECORD = 'passcode_record';

const ENV_PUBLIC_KEY =
  typeof import.meta !== 'undefined' &&
  typeof import.meta.env !== 'undefined' &&
  typeof import.meta.env.VITE_AGRI_LICENSE_PUBLIC_KEY === 'string'
    ? import.meta.env.VITE_AGRI_LICENSE_PUBLIC_KEY.trim()
    : '';

const PINNED_PUBLIC_KEY = ENV_PUBLIC_KEY || DEFAULT_OWNER_PUBLIC_KEY;

const DEVICE_RE = /^[a-f0-9]{64}$/;
const B64URL_RE = /^[A-Za-z0-9_-]+$/;
const EXPIRY_RE = /^\d{4}-\d{2}-\d{2}T23:59:59Z$/;
const TOKEN_ID_RE = /^[a-zA-Z0-9-]{16,64}$/;

export interface VerifiedLicenseInfo {
  holder: string;
  id: string;
  expires: string; // empty string = perpetual
  device: string;
}

export interface AuthGateStatus {
  deviceCode: string;
  publicKeyConfigured: boolean;
  licenseValid: boolean;
  licenseInfo: VerifiedLicenseInfo | null;
  hasPasscode: boolean;
}

function idbReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB auth error'));
  });
}

function openAuthDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(AUTH_DB_NAME, AUTH_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'k' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('تعذر فتح مخزن المصادقة المحلي'));
  });
}

async function getMeta<T>(key: string): Promise<T | undefined> {
  const db = await openAuthDb();
  const tx = db.transaction(STORE_NAME, 'readonly');
  const row = (await idbReq(tx.objectStore(STORE_NAME).get(key))) as { k: string; v: T } | undefined;
  return row?.v;
}

async function putMeta<T>(key: string, value: T): Promise<void> {
  const db = await openAuthDb();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  tx.objectStore(STORE_NAME).put({ k: key, v: value });
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('تعذر الحفظ'));
    tx.onabort = () => reject(tx.error ?? new Error('تم إلغاء الحفظ'));
  });
}

async function deleteMeta(key: string): Promise<void> {
  const db = await openAuthDb();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  tx.objectStore(STORE_NAME).delete(key);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('تعذر الحذف'));
    tx.onabort = () => reject(tx.error ?? new Error('تم إلغاء الحذف'));
  });
}

function b64UrlEncode(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function b64UrlDecode(s: string): Uint8Array {
  if (!B64URL_RE.test(s)) {
    throw new Error('صيغة ترميز غير صالحة');
  }
  const padded = s.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function getOrCreateDeviceCode(): Promise<string> {
  const existing = await getMeta<string>(KEY_DEVICE_CODE);
  if (typeof existing === 'string' && DEVICE_RE.test(existing)) {
    return existing;
  }
  const random = crypto.getRandomValues(new Uint8Array(32));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', random as Uint8Array<ArrayBuffer>));
  const hex = Array.from(digest)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  await putMeta(KEY_DEVICE_CODE, hex);
  return hex;
}

export function isValidPublicKey(publicKey: string): boolean {
  try {
    const raw = b64UrlDecode(publicKey.trim());
    return raw.length === 32;
  } catch {
    return false;
  }
}

export async function verifyLicenseToken(
  token: string,
  publicKey: string,
  deviceCode: string,
  now = new Date(),
): Promise<VerifiedLicenseInfo | null> {
  try {
    if (!token || token.length > 8192 || !DEVICE_RE.test(deviceCode)) return null;
    if (!globalThis.crypto?.subtle) return null;

    const parts = token.trim().split('.');
    if (parts.length !== 3 || parts[0] !== 'AGRI1') return null;

    const keyBytes = b64UrlDecode(publicKey.trim());
    const payloadBytes = b64UrlDecode(parts[1]);
    const sigBytes = b64UrlDecode(parts[2]);
    if (keyBytes.length !== 32 || sigBytes.length !== 64) return null;

    let verified = false;
    try {
      const edKey = await crypto.subtle.importKey(
        'raw',
        keyBytes as Uint8Array<ArrayBuffer>,
        { name: 'Ed25519' },
        false,
        ['verify'],
      );
      verified = await crypto.subtle.verify(
        { name: 'Ed25519' },
        edKey,
        sigBytes as Uint8Array<ArrayBuffer>,
        payloadBytes as Uint8Array<ArrayBuffer>,
      );
    } catch {
      verified = await nobleVerifyEd25519(sigBytes, payloadBytes, keyBytes, { zip215: false });
    }
    if (!verified) return null;

    const data: unknown = JSON.parse(new TextDecoder().decode(payloadBytes));
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    const obj = data as Record<string, unknown>;
    if (
      Object.keys(obj).length !== 6 ||
      obj.v !== 1 ||
      obj.app !== LICENSE_APP_ID ||
      obj.device !== deviceCode
    ) {
      return null;
    }
    if (typeof obj.holder !== 'string' || !obj.holder.trim() || obj.holder.length > 200) {
      return null;
    }
    if (typeof obj.id !== 'string' || !TOKEN_ID_RE.test(obj.id)) {
      return null;
    }
    if (typeof obj.expires !== 'string') return null;
    if (obj.expires.length > 0) {
      if (!EXPIRY_RE.test(obj.expires)) return null;
      const end = new Date(obj.expires);
      if (Number.isNaN(end.getTime()) || now.getTime() > end.getTime()) return null;
    }

    return {
      holder: obj.holder,
      id: obj.id,
      expires: obj.expires,
      device: obj.device,
    };
  } catch {
    return null;
  }
}

export async function getAuthGateStatus(): Promise<AuthGateStatus> {
  const deviceCode = await getOrCreateDeviceCode();
  const publicKeyConfigured = isValidPublicKey(PINNED_PUBLIC_KEY);
  const token = (await getMeta<string>(KEY_LICENSE_TOKEN)) ?? '';
  const passcodeRec = await getMeta<{ salt: string; hash: string }>(KEY_PASSCODE_RECORD);
  const licenseInfo = publicKeyConfigured
    ? await verifyLicenseToken(token, PINNED_PUBLIC_KEY, deviceCode)
    : null;

  return {
    deviceCode,
    publicKeyConfigured,
    licenseValid: licenseInfo !== null,
    licenseInfo,
    hasPasscode: Boolean(passcodeRec?.salt && passcodeRec?.hash),
  };
}

export async function activateLicenseToken(token: string): Promise<VerifiedLicenseInfo> {
  const status = await getAuthGateStatus();
  if (!status.publicKeyConfigured) {
    throw new Error('لم يتم إعداد المفتاح العام للتحقق من الترخيص.');
  }
  const info = await verifyLicenseToken(token, PINNED_PUBLIC_KEY, status.deviceCode);
  if (!info) {
    throw new Error('رمز الترخيص غير صالح لهذا الجهاز أو انتهت صلاحيته.');
  }
  await putMeta(KEY_LICENSE_TOKEN, token.trim());
  return info;
}

export async function clearLicenseToken(): Promise<void> {
  await deleteMeta(KEY_LICENSE_TOKEN);
}

// --- PBKDF2-SHA256 Passcode Authentication ---

async function derivePasscodeBits(password: string, salt: Uint8Array): Promise<Uint8Array> {
  const enc = new TextEncoder().encode(password);
  const baseKey = await crypto.subtle.importKey('raw', enc, 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as Uint8Array<ArrayBuffer>,
      iterations: 600_000,
      hash: 'SHA-256',
    },
    baseKey,
    256,
  );
  return new Uint8Array(bits);
}

export async function setupPasscode(password: string): Promise<void> {
  if (password.length < 12 || password.length > 128) {
    throw new Error('طول عبارة المرور يجب أن يكون من 12 إلى 128 حرفًا.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivePasscodeBits(password, salt);
  await putMeta(KEY_PASSCODE_RECORD, {
    salt: b64UrlEncode(salt),
    hash: b64UrlEncode(hash),
  });
}

export async function verifyPasscode(password: string): Promise<boolean> {
  if (password.length < 12 || password.length > 128) return false;
  const rec = await getMeta<{ salt: string; hash: string }>(KEY_PASSCODE_RECORD);
  if (!rec?.salt || !rec?.hash) return false;
  const salt = b64UrlDecode(rec.salt);
  const expected = b64UrlDecode(rec.hash);
  const actual = await derivePasscodeBits(password, salt);
  return constantTimeEqual(expected, actual);
}
