import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  DatabaseBackup,
  Download,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { BackupSnapshot } from '../types/agri';
import { restoreDatabaseSnapshot } from '../db/agriDb';
import {
  BackupError,
  MAX_BACKUP_FILE,
  createEncryptedBackupPayload,
  decodeAndValidateBackupPayload,
  decryptBackupBytes,
  encryptBackupBytes,
} from '../services/backupCrypto';
import { triggerBlobDownload } from '../services/excelExport';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface BackupViewProps {
  onNotify: (msg: string, isError?: boolean) => void;
}

export function BackupView({ onNotify }: BackupViewProps) {
  const [exportPass, setExportPass] = useState('');
  const [exportPassConfirm, setExportPassConfirm] = useState('');
  const [showExportPass, setShowExportPass] = useState(false);
  const [exporting, setExporting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [restorePass, setRestorePass] = useState('');
  const [showRestorePass, setShowRestorePass] = useState(false);
  const [decoding, setDecoding] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [previewSnap, setPreviewSnap] = useState<BackupSnapshot | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const handleCreateBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (exportPass.length < 12 || exportPass.length > 128) {
      onNotify('طول عبارة المرور يجب أن يكون من 12 إلى 128 حرفًا.', true);
      return;
    }
    if (exportPass !== exportPassConfirm) {
      onNotify('عبارة المرور وتأكيدها غير متطابقتين.', true);
      return;
    }
    setExporting(true);
    try {
      const payload = await createEncryptedBackupPayload();
      const encrypted = await encryptBackupBytes(payload, exportPass);
      const blob = new Blob([encrypted as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' });
      const dateStr = new Date().toISOString().slice(0, 10);
      triggerBlobDownload(blob, `agriculture_backup_${dateStr}.agribak`);
      setExportPass('');
      setExportPassConfirm('');
      onNotify('تم إنشاء وتنزيل النسخة الاحتياطية المشفرة (.agribak) بنجاح.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر إنشاء النسخة الاحتياطية.', true);
    } finally {
      setExporting(false);
    }
  };

  const handlePreflightRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    setRestoreError(null);
    setPreviewSnap(null);

    if (!selectedFile) {
      setRestoreError('اختر ملف نسخة احتياطية (.agribak) أولًا.');
      return;
    }
    if (selectedFile.size > MAX_BACKUP_FILE) {
      setRestoreError('حجم الملف يتجاوز الحد الأقصى المسموح (36 MiB).');
      return;
    }
    if (restorePass.length < 12 || restorePass.length > 128) {
      setRestoreError('طول عبارة المرور يجب أن يكون من 12 إلى 128 حرفًا.');
      return;
    }

    setDecoding(true);
    try {
      const bytes = new Uint8Array(await selectedFile.arrayBuffer());
      const payload = await decryptBackupBytes(bytes, restorePass);
      const snap = decodeAndValidateBackupPayload(payload);
      setPreviewSnap(snap);
    } catch (err) {
      if (err instanceof BackupError) {
        setRestoreError(err.message);
      } else {
        setRestoreError('تعذر فك تشفير أو فحص النسخة الاحتياطية.');
      }
    } finally {
      setDecoding(false);
    }
  };

  const handleDownloadSafetyCopy = async () => {
    const pass = exportPass.length >= 12 ? exportPass : restorePass;
    if (pass.length < 12) {
      onNotify('أدخل عبارة مرور لا تقل عن 12 حرفًا في حقل التشفير لحفظ نسخة أمان أولًا.', true);
      return;
    }
    try {
      const payload = await createEncryptedBackupPayload();
      const encrypted = await encryptBackupBytes(payload, pass);
      const blob = new Blob([encrypted as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' });
      triggerBlobDownload(blob, `safety_snapshot_${Date.now()}.agribak`);
      onNotify('تم حفظ نسخة الأمان الحالية قبل الاستعادة.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ نسخة الأمان.', true);
    }
  };

  const executeRestore = async () => {
    if (!previewSnap) return;
    setConfirmOpen(false);
    setRestoring(true);
    setRestoreError(null);
    try {
      await restoreDatabaseSnapshot(previewSnap);
      setPreviewSnap(null);
      setSelectedFile(null);
      setRestorePass('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      onNotify('تمت استعادة قاعدة البيانات بنجاح وبشكل ذري كامل.');
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : 'تعذر تطبيق النسخة الاحتياطية على قاعدة البيانات.');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#171B17] border border-[#262D26] rounded-2xl p-5">
        <h1 className="text-xl font-bold text-white">إدارة البيانات والنسخ الاحتياطي المشفر</h1>
        <p className="mt-1 text-sm text-[#9BA69B]">
          إنشاء واستعادة ملفات (.agribak) المتوافقة مع معيار AGRIBK01 بتشفير PBKDF2-SHA256 + AES-256-GCM.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#171B17] border border-[#262D26] rounded-2xl p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-full bg-[#1E5C34] text-white flex items-center justify-center shrink-0">
              <DatabaseBackup className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">إنشاء نسخة احتياطية مشفرة</h2>
              <p className="mt-1 text-xs text-[#9BA69B] leading-relaxed">
                تتضمن جميع الاستمارات والمزارعين والتقارير الفنية والمرفقات وإعدادات المكتب. احفظ عبارة المرور في مكان آمن.
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleCreateBackup(e)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#C8D3C8] mb-1.5">
                عبارة المرور (12 حرفًا على الأقل)
              </label>
              <div className="relative">
                <input
                  type={showExportPass ? 'text' : 'password'}
                  value={exportPass}
                  onChange={(e) => setExportPass(e.target.value)}
                  minLength={12}
                  maxLength={128}
                  required
                  dir="ltr"
                  placeholder="••••••••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#111511] border border-[#2B342B] text-sm text-[#EDF2ED] placeholder-[#6B766B] focus:outline-none focus:border-[#4B9B64]"
                />
                <button
                  type="button"
                  onClick={() => setShowExportPass((v) => !v)}
                  aria-label={showExportPass ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9BA69B] hover:text-white cursor-pointer"
                >
                  {showExportPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#C8D3C8] mb-1.5">تأكيد عبارة المرور</label>
              <input
                type={showExportPass ? 'text' : 'password'}
                value={exportPassConfirm}
                onChange={(e) => setExportPassConfirm(e.target.value)}
                minLength={12}
                maxLength={128}
                required
                dir="ltr"
                placeholder="••••••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#111511] border border-[#2B342B] text-sm text-[#EDF2ED] placeholder-[#6B766B] focus:outline-none focus:border-[#4B9B64]"
              />
            </div>

            <div className="p-3 rounded-xl bg-[#111511] border border-[#262D26] flex items-center gap-2 text-xs text-[#9BA69B]">
              <Lock className="w-4 h-4 text-[#69C781] shrink-0" />
              <span>التشفير يتم محليًا بالكامل عبر WebCrypto دون إرسال أي بيانات للخادم.</span>
            </div>

            <button
              type="submit"
              disabled={exporting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#245B3D] text-white text-sm font-medium hover:bg-[#1E5C34] disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{exporting ? 'جاري التشفير والتنزيل...' : 'إنشاء وتنزيل ملف (.agribak)'}</span>
            </button>
          </form>
        </section>

        <section className="bg-[#171B17] border border-[#262D26] rounded-2xl p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-full bg-amber-900/50 text-amber-300 flex items-center justify-center shrink-0">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">استعادة نسخة احتياطية</h2>
              <p className="mt-1 text-xs text-[#9BA69B] leading-relaxed">
                يتم فك التشفير والتحقق من البصمة والعلاقات المرجعية ومعاينة الأعداد قبل استبدال البيانات الحالية.
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handlePreflightRestore(e)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#C8D3C8] mb-1.5">ملف النسخة (.agribak)</label>
              <input
                ref={fileInputRef}
                type="file"
                accept=".agribak,application/octet-stream"
                onChange={(e) => {
                  setSelectedFile(e.target.files?.[0] ?? null);
                  setPreviewSnap(null);
                  setRestoreError(null);
                }}
                className="block w-full text-sm text-[#B7C2B7] file:ml-3 file:py-2 file:px-4 file:rounded-xl file:border file:border-[#2F3B2F] file:text-xs file:font-medium file:bg-[#111511] file:text-[#EDF2ED] hover:file:bg-[#1D231D] cursor-pointer"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#C8D3C8] mb-1.5">عبارة مرور النسخة</label>
              <div className="relative">
                <input
                  type={showRestorePass ? 'text' : 'password'}
                  value={restorePass}
                  onChange={(e) => setRestorePass(e.target.value)}
                  minLength={12}
                  maxLength={128}
                  required
                  dir="ltr"
                  placeholder="••••••••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#111511] border border-[#2B342B] text-sm text-[#EDF2ED] placeholder-[#6B766B] focus:outline-none focus:border-[#4B9B64]"
                />
                <button
                  type="button"
                  onClick={() => setShowRestorePass((v) => !v)}
                  aria-label={showRestorePass ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9BA69B] hover:text-white cursor-pointer"
                >
                  {showRestorePass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {restoreError && (
              <div className="p-3.5 rounded-xl border border-red-500/40 bg-red-950/40 text-xs text-red-300 leading-relaxed">
                {restoreError}
              </div>
            )}

            <button
              type="submit"
              disabled={decoding || restoring}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#2F3B2F] bg-[#111511] text-[#EDF2ED] text-sm font-medium hover:bg-[#1D231D] disabled:opacity-50 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#69C781]" />
              <span>{decoding ? 'جاري فك التشفير والفحص...' : 'فحص النسخة قبل الاستعادة'}</span>
            </button>
          </form>

          {previewSnap && (
            <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-950/25 space-y-4">
              <div className="flex items-center gap-2 text-[#69C781] font-bold text-sm">
                <CheckCircle2 className="w-4 h-4" />
                <span>النسخة سليمة وجاهزة للاستعادة</span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs text-[#DCE6DC]">
                <div className="p-2.5 rounded-lg bg-[#111511] border border-[#262D26]">
                  المزارعون: <span className="font-bold font-mono-num text-white">{previewSnap.tables.farmers.length}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-[#111511] border border-[#262D26]">
                  الاستمارات: <span className="font-bold font-mono-num text-white">{previewSnap.tables.surveys.length}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-[#111511] border border-[#262D26]">
                  التقارير الفنية: <span className="font-bold font-mono-num text-white">{previewSnap.tables.technical_reports.length}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-[#111511] border border-[#262D26]">
                  المرفقات: <span className="font-bold font-mono-num text-white">{previewSnap.tables.report_attachments.length}</span>
                </div>
              </div>

              <div className="text-xs text-[#9BA69B] font-mono-num">
                تاريخ الإنشاء: {new Date(previewSnap.createdAt).toLocaleString('ar-EG')}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleDownloadSafetyCopy()}
                  className="px-3 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-xs font-medium text-[#EDF2ED] hover:bg-[#1D231D] cursor-pointer"
                >
                  حفظ نسخة أمان أولًا
                </button>
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => setConfirmOpen(true)}
                  className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                >
                  {restoring ? 'جاري الاستعادة...' : 'تنفيذ الاستعادة واستبدال البيانات'}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        danger
        title="تأكيد استعادة النسخة الاحتياطية"
        body="سيتم استبدال جميع السجلات الحالية في المتصفح بمحتوى هذه النسخة الاحتياطية بشكل كامل. هل أنت متأكد من المتابعة؟"
        confirmLabel="نعم، تنفيذ الاستعادة"
        onConfirm={() => void executeRestore()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
