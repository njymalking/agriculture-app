import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  FileText,
  ImagePlus,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { triggerBlobDownload } from '../services/excelExport';
import type {
  FarmerSummary,
  RecordStatus,
  ReportAttachmentDraft,
  ReportFullData,
  ReportListItem,
  TechnicalReportFields,
} from '../types/agri';
import {
  MAX_ATTACHMENTS,
  MAX_BENEFICIARIES,
  REPORT_FIELDS,
  cleanStr,
  decodeBeneficiaries,
  imageDataUri,
  prepareUploadedImage,
  validateReport,
} from '../data/fieldSpec';
import {
  deleteReportDraft,
  listFarmers,
  listReports,
  loadReport,
  saveReport,
} from '../db/agriDb';
import { exportReportsDocx } from '../services/docxExport';
import { buildBatchReportHtml } from '../services/printHtml';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface ReportsViewProps {
  onNotify: (msg: string, isError?: boolean) => void;
}

const EMPTY_REPORT_FIELDS: TechnicalReportFields = {
  activity_date: new Date().toISOString().slice(0, 10),
  display_hijri_date: '',
  governorate: '',
  district: '',
  isolation: '',
  village: '',
  description: '',
  indicator: '',
  unit: '',
  achieved: '',
  executor: '',
  director_role: '',
  coordinator_role: '',
  association_role: '',
  challenges: '',
  outcomes: '',
};

function fullDataToFormFields(data: ReportFullData): TechnicalReportFields {
  const v = data.values;
  return {
    activity_date: v.activity_date ?? '',
    display_hijri_date: v.display_hijri_date ?? '',
    governorate: v.governorate ?? '',
    district: v.district ?? '',
    isolation: v.isolation ?? '',
    village: v.village ?? '',
    description: v.description ?? '',
    indicator: v.indicator ?? '',
    unit: v.unit ?? '',
    achieved: v.achieved == null ? '' : String(v.achieved),
    executor: v.executor ?? '',
    director_role: v.director_role ?? '',
    coordinator_role: v.coordinator_role ?? '',
    association_role: v.association_role ?? '',
    challenges: v.challenges ?? '',
    outcomes: v.outcomes ?? '',
  };
}

export function ReportsView({ onNotify }: ReportsViewProps) {
  const [rows, setRows] = useState<ReportListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<RecordStatus | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);

  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const [editing, setEditing] = useState<{
    id?: number;
    wasApproved: boolean;
    fields: TechnicalReportFields;
    images: ReportAttachmentDraft[];
    beneficiaries: Map<number, string>;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);

  const [printPreview, setPrintPreview] = useState<{
    html: string;
    title: string;
  } | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listReports(search, statusFilter);
      setRows(data);
    } catch {
      setError('تعذر تحميل قائمة التقارير الفنية.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const toggleSelection = (id: number) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 10) {
        onNotify('الحد الأقصى للدفعة الواحدة هو 10 تقارير.', true);
        return prev;
      }
      return [...prev, id];
    });
  };

  const openEditor = async (item?: ReportListItem) => {
    if (!item) {
      setEditing({
        wasApproved: false,
        fields: { ...EMPTY_REPORT_FIELDS, activity_date: new Date().toISOString().slice(0, 10) },
        images: [],
        beneficiaries: new Map(),
      });
      return;
    }
    setBusyId(item.id);
    try {
      const full = await loadReport(item.id);
      const benObj = decodeBeneficiaries(full.values.beneficiaries_json);
      const benMap = new Map<number, string>();
      for (const [k, v] of Object.entries(benObj)) {
        benMap.set(Number(k), v);
      }
      setEditing({
        id: full.id,
        wasApproved: full.values.status === 'approved',
        fields: fullDataToFormFields(full),
        images: full.images,
        beneficiaries: benMap,
      });
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'تعذر فتح التقرير الفني.', true);
    } finally {
      setBusyId(null);
    }
  };

  const handlePrintBatch = async (ids: number[]) => {
    if (ids.length === 0 || ids.length > 10) {
      onNotify('اختر من تقرير واحد إلى 10 تقارير للطباعة.', true);
      return;
    }
    setBatchBusy(true);
    try {
      const reports = await Promise.all(ids.map((id) => loadReport(id)));
      const html = buildBatchReportHtml(reports);
      setPrintPreview({
        html,
        title: ids.length === 1 ? `معاينة التقرير الفني #${ids[0]}` : `معاينة طباعة (${ids.length} تقارير)`,
      });
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'تعذر تجهيز معاينة الطباعة.', true);
    } finally {
      setBatchBusy(false);
    }
  };

  const handleDocxBatch = async (ids: number[]) => {
    if (ids.length === 0 || ids.length > 10) {
      onNotify('اختر من تقرير واحد إلى 10 تقارير لتصدير Word.', true);
      return;
    }
    setBatchBusy(true);
    try {
      const reports = await Promise.all(ids.map((id) => loadReport(id)));
      await exportReportsDocx(reports);
      onNotify('تم إنشاء وتنزيل ملف Word (.docx) بنجاح.');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'تعذر تصدير ملف Word.', true);
    } finally {
      setBatchBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (deleteTarget == null) return;
    const id = deleteTarget;
    setDeleteTarget(null);
    setBusyId(id);
    try {
      await deleteReportDraft(id);
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      onNotify('تم حذف المسودة بنجاح.');
      await reload();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'يسمح بحذف المسودات فقط.', true);
    } finally {
      setBusyId(null);
    }
  };

  if (editing) {
    return (
      <ReportFormEditor
        reportId={editing.id}
        wasApproved={editing.wasApproved}
        initialFields={editing.fields}
        initialImages={editing.images}
        initialBeneficiaries={editing.beneficiaries}
        onCancel={() => setEditing(null)}
        onSaved={async (savedId) => {
          setEditing(null);
          onNotify(`تم حفظ التقرير الفني رقم ${savedId} بنجاح.`);
          await reload();
        }}
        onNotify={onNotify}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-[20px] bg-gradient-to-br from-[#266141] to-[#1D4E32] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 text-white">
        <div>
          <h1 className="text-xl font-bold text-white">التقارير الفنية</h1>
          <p className="mt-1 text-sm text-white/85">
            توثيق الأنشطة الميدانية بالصور والمستفيدين، ومعاينة طباعة A4 وتصدير Word حتى 10 تقارير في الدفعة.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void openEditor()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#1D4E32] text-sm font-bold hover:bg-white/90 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>تقرير فني جديد</span>
        </button>
      </div>

      {selectedIds.length > 0 && (
        <div className="bg-[#1E5C34] text-white rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-medium">
            تم تحديد <span className="font-bold font-mono-num">{selectedIds.length}</span> / 10 تقارير للدفعة
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={batchBusy}
              onClick={() => void handlePrintBatch(selectedIds)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white text-[#1D4E32] text-xs font-bold hover:bg-white/90 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة / PDF ({selectedIds.length})</span>
            </button>
            <button
              type="button"
              disabled={batchBusy}
              onClick={() => void handleDocxBatch(selectedIds)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#133B22] border border-white/25 text-white text-xs font-semibold hover:bg-[#0E2E1A] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>تصدير Word (.docx)</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-3 py-1.5 rounded-xl text-xs text-white/90 hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
            >
              إلغاء التحديد
            </button>
          </div>
        </div>
      )}

      <div className="bg-[#171B17] border border-[#262D26] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#8B968B] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث برقم التقرير أو الوصف أو المؤشر أو الموقع أو التاريخ..."
              className="w-full pr-10 pl-4 py-2 rounded-xl bg-[#111511] border border-[#2B342B] text-sm text-[#EDF2ED] placeholder-[#7B867B] focus:outline-none focus:border-[#4B9B64]"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#111511] border border-[#262D26] self-start">
            {(
              [
                [null, 'الكل'],
                ['draft', 'المسودات'],
                ['approved', 'المعتمدة'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={String(val)}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === val
                    ? 'bg-[#245B3D] text-white'
                    : 'text-[#9BA69B] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 py-4">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-14 rounded-xl bg-[#1D231D] animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="p-6 text-center text-sm text-red-400 space-y-3">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => void reload()}
              className="px-4 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-[#EDF2ED] text-sm font-medium hover:bg-[#1D231D] cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <p className="text-sm text-[#9BA69B]">لا توجد تقارير فنية مطابقة حاليًا.</p>
            <button
              type="button"
              onClick={() => void openEditor()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#245B3D] text-white text-sm font-medium hover:bg-[#1E5C34] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إنشاء أول تقرير فني</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto border border-[#262D26] rounded-xl">
            <table className="w-full text-right text-sm">
              <thead className="bg-[#121612] border-b border-[#262D26] text-xs font-semibold text-[#9BA69B]">
                <tr>
                  <th className="py-3 px-3 w-10 text-center">تحديد</th>
                  <th className="py-3 px-3 w-16">الرقم</th>
                  <th className="py-3 px-3">التاريخ</th>
                  <th className="py-3 px-3">الموقع</th>
                  <th className="py-3 px-3">المؤشر والمنجز</th>
                  <th className="py-3 px-3">الحالة</th>
                  <th className="py-3 px-3 text-left">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222822]">
                {rows.map((r) => {
                  const checked = selectedIds.includes(r.id);
                  const approved = r.status === 'approved';
                  const isBusy = busyId === r.id || batchBusy;
                  const place = [r.governorate, r.district].filter(Boolean).join(' · ');
                  return (
                    <tr
                      key={r.id}
                      className={`transition-colors ${checked ? 'bg-[#1D2F23]' : 'hover:bg-[#1C221C]'}`}
                    >
                      <td className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelection(r.id)}
                          aria-label={`تحديد التقرير رقم ${r.id}`}
                          className="w-4 h-4 accent-[#245B3D] rounded cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3 font-mono-num tabular-nums text-[#C8D3C8] font-medium">{r.id}</td>
                      <td className="py-3 px-3 font-mono-num tabular-nums text-[#C8D3C8] whitespace-nowrap">
                        {r.activity_date || '—'}
                      </td>
                      <td className="py-3 px-3 text-[#B7C2B7]">{place || '—'}</td>
                      <td className="py-3 px-3 text-white max-w-xs">
                        <div className="font-medium truncate">{r.indicator || r.description || '—'}</div>
                        {r.achieved != null && (
                          <div className="text-xs text-[#9BA69B] mt-0.5 font-mono-num">
                            {r.achieved} {r.unit || ''}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            approved ? 'text-[#69C781]' : 'text-amber-300'
                          }`}
                        >
                          {approved ? 'معتمد' : 'مسودة'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-left">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handlePrintBatch([r.id])}
                            title="معاينة وطباعة A4 / PDF"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#2F3B2F] bg-[#111511] text-xs font-medium text-[#EDF2ED] hover:bg-[#1E5C34] hover:border-[#245B3D] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>طباعة</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDocxBatch([r.id])}
                            title="تصدير إلى ملف Word"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#2F3B2F] bg-[#111511] text-xs font-medium text-[#EDF2ED] hover:bg-[#1D231D] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Word</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void openEditor(r)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#2F3B2F] bg-[#111511] text-xs font-medium text-[#EDF2ED] hover:bg-[#1D231D] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>تعديل</span>
                          </button>

                          {!approved && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setDeleteTarget(r.id)}
                              aria-label="حذف المسودة"
                              className="p-1.5 rounded-xl border border-red-500/40 bg-red-950/30 text-red-300 hover:bg-red-950/50 disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {printPreview && (
        <PrintPreviewModal
          html={printPreview.html}
          title={printPreview.title}
          onClose={() => setPrintPreview(null)}
        />
      )}

      <ConfirmDialog
        open={deleteTarget != null}
        danger
        title="حذف مسودة التقرير"
        body="سيتم حذف مسودة التقرير الفني وجميع صورها المرفقة نهائيًا. هل تريد المتابعة؟"
        confirmLabel="حذف المسودة"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

interface PrintPreviewModalProps {
  html: string;
  title: string;
  onClose: () => void;
}

function PrintPreviewModal({ html, title, onClose }: PrintPreviewModalProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [readyState, setReadyState] = useState<{ ready: boolean; pages: number; error: string | null }>({
    ready: false,
    pages: 0,
    error: null,
  });

  useEffect(() => {
    const onMsg = (ev: MessageEvent) => {
      const data = ev.data as { type?: string; ready?: boolean; pages?: number; error?: string | null } | null;
      if (data && data.type === 'AGRI_PRINT_READY') {
        setReadyState({
          ready: Boolean(data.ready),
          pages: Number(data.pages ?? 0),
          error: data.error ?? null,
        });
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  const triggerPrint = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/80 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bg-[#171B17] rounded-t-2xl border border-[#2B342B] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-sm sm:text-base font-bold text-white">{title}</h2>
          {readyState.pages > 0 && (
            <span className="text-xs text-[#9BA69B] font-mono-num">
              · {readyState.pages} صفحة A4
            </span>
          )}
          {readyState.error && (
            <span className="text-xs text-red-400 font-medium">
              · تنبيه تنسيق: {readyState.error}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              triggerBlobDownload(
                new Blob([html], { type: 'text/html;charset=utf-8' }),
                `agriculture_report_${Date.now()}.html`,
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-xs sm:text-sm font-medium text-[#EDF2ED] hover:bg-[#1D231D] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#69C781]" />
            <span>حفظ / مشاركة</span>
          </button>
          <button
            type="button"
            onClick={triggerPrint}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#245B3D] text-white text-xs sm:text-sm font-medium hover:bg-[#1E5C34] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة / حفظ كـ PDF</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-xs sm:text-sm font-medium text-[#EDF2ED] hover:bg-[#1D231D] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>إغلاق</span>
          </button>
        </div>
      </div>

      <div className="flex-1 bg-slate-200 rounded-b-2xl overflow-hidden border-x border-b border-[#2B342B]">
        <iframe
          ref={iframeRef}
          title={title}
          srcDoc={html}
          className="w-full h-full border-0 bg-slate-200"
        />
      </div>
    </div>
  );
}

interface ReportFormEditorProps {
  reportId?: number;
  wasApproved: boolean;
  initialFields: TechnicalReportFields;
  initialImages: ReportAttachmentDraft[];
  initialBeneficiaries: Map<number, string>;
  onCancel: () => void;
  onSaved: (id: number) => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

function ReportFormEditor({
  reportId,
  wasApproved,
  initialFields,
  initialImages,
  initialBeneficiaries,
  onCancel,
  onSaved,
  onNotify,
}: ReportFormEditorProps) {
  const [fields, setFields] = useState<TechnicalReportFields>(initialFields);
  const [images, setImages] = useState<ReportAttachmentDraft[]>(initialImages);
  const [beneficiaries, setBeneficiaries] = useState<Map<number, string>>(() => new Map(initialBeneficiaries));
  const [errors, setErrors] = useState<Partial<Record<keyof TechnicalReportFields, string>>>({});
  const [saving, setSaving] = useState(false);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [farmersList, setFarmersList] = useState<FarmerSummary[]>([]);
  const [pickerSearch, setPickerSearch] = useState('');
  const [loadingFarmers, setLoadingFarmers] = useState(false);

  const updateField = (key: keyof TechnicalReportFields, val: string) => {
    setFields((prev) => ({ ...prev, [key]: val }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleUploadPhotos = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    if (images.length + files.length > MAX_ATTACHMENTS) {
      onNotify(`الحد الأقصى للصور المرفقة هو ${MAX_ATTACHMENTS} صورة.`, true);
      return;
    }
    const added: ReportAttachmentDraft[] = [];
    for (const file of files) {
      try {
        const prepared = await prepareUploadedImage(file);
        added.push(prepared);
      } catch (e) {
        onNotify(e instanceof Error ? e.message : `تعذر معالجة الصورة ${file.name}`, true);
      }
    }
    if (added.length > 0) {
      setImages((prev) => [...prev, ...added]);
    }
  };

  const moveImage = (index: number, delta: -1 | 1) => {
    setImages((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const openBeneficiaryPicker = async () => {
    setPickerOpen(true);
    setLoadingFarmers(true);
    try {
      const list = await listFarmers();
      setFarmersList(list);
    } catch {
      onNotify('تعذر تحميل قائمة المزارعين.', true);
    } finally {
      setLoadingFarmers(false);
    }
  };

  const toggleBeneficiary = (farmer: FarmerSummary) => {
    setBeneficiaries((prev) => {
      const next = new Map(prev);
      if (next.has(farmer.id)) {
        next.delete(farmer.id);
      } else {
        if (next.size >= MAX_BENEFICIARIES) {
          onNotify(`الحد الأقصى للمستفيدين في التقرير الواحد هو ${MAX_BENEFICIARIES}.`, true);
          return prev;
        }
        next.set(farmer.id, farmer.full_name);
      }
      return next;
    });
  };

  const handleSave = async (approved: boolean) => {
    const valErrors = validateReport(fields, approved);
    setErrors(valErrors);
    if (Object.keys(valErrors).length > 0) {
      onNotify(Object.values(valErrors)[0] ?? 'يرجى مراجعة الحقول المطلوبة.', true);
      return;
    }
    setSaving(true);
    try {
      const id = await saveReport(fields, images, {
        id: reportId,
        approved,
        beneficiaryIds: Array.from(beneficiaries.keys()),
      });
      await onSaved(id);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'تعذر حفظ التقرير الفني.', true);
    } finally {
      setSaving(false);
    }
  };

  const filteredFarmers = farmersList.filter((f) => {
    const q = pickerSearch.trim();
    if (!q) return true;
    return (
      f.full_name.includes(q) ||
      String(f.id).includes(q) ||
      cleanStr(f.governorate).includes(q) ||
      cleanStr(f.district).includes(q)
    );
  });

  return (
    <div dir="rtl" className="space-y-6 text-right">
      <div className="bg-[#171B17] border border-[#262D26] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white">
            {reportId != null ? `تعديل التقرير الفني #${reportId}` : 'إنشاء تقرير فني جديد'}
          </h1>
          <p className="mt-1 text-sm text-[#9BA69B]">
            سجل تفاصيل النشاط الميداني، أرفق الصور التوثيقية، وحدد المزارعين المستفيدين.
          </p>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-sm font-medium text-[#EDF2ED] hover:bg-[#1D231D] cursor-pointer"
        >
          عودة للقائمة
        </button>
      </div>

      <section className="bg-[#171B17] border border-[#262D26] rounded-2xl p-6 space-y-5">
        <h2 className="text-base font-bold text-white">بيانات النشاط الميداني</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {REPORT_FIELDS.map((f) => {
            const err = errors[f.key];
            const isFull = f.type === 'textarea';
            const isNumeric = f.type === 'number';
            return (
              <div key={f.key} className={isFull ? 'md:col-span-2' : ''}>
                <label className="block text-xs font-semibold text-[#C8D3C8] mb-1.5">{f.label}</label>
                {f.type === 'textarea' ? (
                  <textarea
                    rows={3}
                    dir="rtl"
                    value={fields[f.key]}
                    onChange={(e) => updateField(f.key, e.target.value)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm bg-[#111511] text-[#EDF2ED] text-right focus:outline-none ${
                      err ? 'border-red-500' : 'border-[#2B342B] focus:border-[#4B9B64]'
                    }`}
                  />
                ) : (
                  <input
                    type={f.type === 'date' ? 'date' : 'text'}
                    inputMode={isNumeric ? 'decimal' : undefined}
                    dir={isNumeric || f.type === 'date' ? 'ltr' : 'rtl'}
                    value={fields[f.key]}
                    onChange={(e) => updateField(f.key, e.target.value)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm bg-[#111511] text-[#EDF2ED] focus:outline-none ${
                      isNumeric || f.type === 'date' ? 'font-mono-num text-left' : 'text-right'
                    } ${err ? 'border-red-500' : 'border-[#2B342B] focus:border-[#4B9B64]'}`}
                  />
                )}
                {err && <p className="mt-1 text-xs text-red-400">{err}</p>}
              </div>
            );
          })}
        </div>
      </section>

      <section className="bg-[#171B17] border border-[#262D26] rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">
              المزارعون المستفيدون ({beneficiaries.size} / {MAX_BENEFICIARIES})
            </h2>
            <p className="text-xs text-[#9BA69B] mt-0.5">
              تُطبع قائمة المستفيدين تلقائيًا في صفحات ملحقة بالتقرير وتُدرج في كشف الإحصائيات الشهري.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void openBeneficiaryPicker()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-xs sm:text-sm font-medium text-[#EDF2ED] hover:bg-[#1D231D] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Users className="w-4 h-4 text-[#69C781]" />
            <span>اختيار المستفيدين من السجل</span>
          </button>
        </div>

        {beneficiaries.size === 0 ? (
          <p className="text-xs text-[#9BA69B] py-3">لم يتم تحديد مزارعين مستفيدين لهذا النشاط بعد.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto p-1">
            {Array.from(beneficiaries.entries()).map(([fid, fname]) => (
              <div
                key={fid}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[#262D26] bg-[#111511] text-xs"
              >
                <span className="font-medium text-[#EDF2ED] truncate">
                  <span className="font-mono-num text-[#9BA69B] ml-1">#{fid}</span>
                  {fname}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setBeneficiaries((prev) => {
                      const next = new Map(prev);
                      next.delete(fid);
                      return next;
                    })
                  }
                  aria-label={`إزالة ${fname}`}
                  className="text-[#9BA69B] hover:text-red-400 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="bg-[#171B17] border border-[#262D26] rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">
              المؤيدات المستندية والصور ({images.length} / {MAX_ATTACHMENTS})
            </h2>
            <p className="text-xs text-[#9BA69B] mt-0.5">
              يتم ضغط الصور تلقائيًا لتناسب حدود الطباعة وملفات Word دون تعليق.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-xs sm:text-sm font-medium text-[#EDF2ED] hover:bg-[#1D231D] cursor-pointer whitespace-nowrap shrink-0">
            <ImagePlus className="w-4 h-4 text-[#69C781]" />
            <span>إضافة صور</span>
            <input
              type="file"
              multiple
              accept="image/png,image/jpeg,image/*"
              className="hidden"
              onChange={(e) => {
                const list = e.target.files;
                void handleUploadPhotos(list).finally(() => {
                  e.target.value = '';
                });
              }}
            />
          </label>
        </div>

        {images.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#9BA69B] border border-dashed border-[#2F3B2F] rounded-xl">
            لا توجد صور مرفقة. استخدم زر «إضافة صور» لإرفاق صور ميدانية بصيغة JPEG أو PNG.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {images.map((img, idx) => (
              <div key={idx} className="p-3.5 rounded-xl border border-[#262D26] bg-[#111511] space-y-3">
                <div className="aspect-[16/10] bg-white border border-[#2B342B] rounded-xl overflow-hidden flex items-center justify-center p-1">
                  <img
                    src={imageDataUri(img.bytes)}
                    alt={`مرفق ${idx + 1}`}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <input
                  type="text"
                  dir="rtl"
                  maxLength={500}
                  value={img.caption}
                  onChange={(e) => {
                    const val = e.target.value;
                    setImages((prev) => prev.map((item, i) => (i === idx ? { ...item, caption: val } : item)));
                  }}
                  placeholder={`وصف أو تعليق للصورة رقم ${idx + 1} (اختياري)`}
                  className="w-full px-3 py-1.5 rounded-xl border border-[#2B342B] bg-[#171B17] text-xs text-[#EDF2ED] text-right focus:outline-none focus:border-[#4B9B64]"
                />
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#9BA69B] font-mono-num">
                    صورة {idx + 1} · {Math.round(img.bytes.length / 1024)} KB
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveImage(idx, -1)}
                      aria-label="تحريك للأعلى"
                      className="p-1.5 rounded-lg border border-[#2F3B2F] bg-[#171B17] text-[#C8D3C8] hover:bg-[#1D231D] disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === images.length - 1}
                      onClick={() => moveImage(idx, 1)}
                      aria-label="تحريك للأسفل"
                      className="p-1.5 rounded-lg border border-[#2F3B2F] bg-[#171B17] text-[#C8D3C8] hover:bg-[#1D231D] disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="حذف الصورة"
                      className="p-1.5 rounded-lg border border-red-500/40 bg-red-950/30 text-red-300 hover:bg-red-950/50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="bg-[#171B17] border border-[#262D26] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-sm font-medium text-[#EDF2ED] hover:bg-[#1D231D] cursor-pointer"
        >
          إلغاء
        </button>

        <div className="flex flex-wrap items-center gap-3">
          {!wasApproved && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave(false)}
              className="px-4 py-2.5 rounded-xl border border-[#2F3B2F] bg-[#111511] text-sm font-medium text-[#EDF2ED] hover:bg-[#1D231D] disabled:opacity-50 cursor-pointer"
            >
              حفظ كمسودة
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#245B3D] text-white text-sm font-medium hover:bg-[#1E5C34] disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{wasApproved ? 'حفظ التعديلات (معتمد)' : 'اعتماد التقرير'}</span>
          </button>
        </div>
      </div>

      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="اختيار المزارعين المستفيدين"
        >
          <div dir="rtl" className="w-full max-w-2xl max-h-[85vh] bg-[#171B17] rounded-2xl border border-[#2B342B] flex flex-col">
            <div className="p-4 border-b border-[#232923] flex items-center justify-between gap-3">
              <h3 className="text-base font-bold text-white">
                اختيار المزارعين المستفيدين ({beneficiaries.size} / {MAX_BENEFICIARIES})
              </h3>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="إغلاق"
                className="p-1.5 rounded-lg text-[#9BA69B] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-[#232923]">
              <div className="relative">
                <Search className="w-4 h-4 text-[#8B968B] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="بحث باسم المزارع أو المحافظة أو المديرية..."
                  className="w-full pr-10 pl-4 py-2 rounded-xl bg-[#111511] border border-[#2B342B] text-sm text-[#EDF2ED]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {loadingFarmers ? (
                <p className="text-center text-sm text-[#9BA69B] py-8">جاري تحميل سجل المزارعين...</p>
              ) : filteredFarmers.length === 0 ? (
                <p className="text-center text-sm text-[#9BA69B] py-8">
                  لا توجد سجلات مزارعين مطابقة. سجّل مزارعًا عبر المسح الزراعي أولًا.
                </p>
              ) : (
                filteredFarmers.map((f) => {
                  const checked = beneficiaries.has(f.id);
                  const place = [f.governorate, f.district].filter(Boolean).join(' · ');
                  return (
                    <label
                      key={f.id}
                      className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                        checked ? 'border-[#4B9B64] bg-[#1D2F23]' : 'border-[#262D26] bg-[#111511] hover:bg-[#1C221C]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleBeneficiary(f)}
                          className="w-4 h-4 accent-[#245B3D] rounded cursor-pointer"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-white truncate">{f.full_name}</div>
                          <div className="text-xs text-[#9BA69B] truncate">
                            #{f.id} {place ? `· ${place}` : ''}
                          </div>
                        </div>
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            <div className="p-4 border-t border-[#232923] flex justify-end">
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="px-5 py-2 rounded-xl bg-[#245B3D] text-white text-sm font-medium hover:bg-[#1E5C34] cursor-pointer"
              >
                تم ({beneficiaries.size})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
