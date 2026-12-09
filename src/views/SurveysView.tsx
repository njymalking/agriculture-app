import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { FarmerSummary, RecordStatus, SurveyFieldSpec, SurveyListItem } from '../types/agri';
import {
  BASE_SURVEY_FIELDS,
  SURVEY_GROUPS,
  cleanStr,
  validateSurvey,
} from '../data/fieldSpec';
import {
  deleteSurveyDraft,
  getSurveyDefaults,
  listFarmers,
  listSurveys,
  loadSurveyValues,
  saveSurvey,
} from '../db/agriDb';
import { exportIndividualExcel } from '../services/excelExport';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface SurveysViewProps {
  onNotify: (msg: string, isError?: boolean) => void;
}

export function SurveysView({ onNotify }: SurveysViewProps) {
  const [rows, setRows] = useState<SurveyListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<RecordStatus | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const [editing, setEditing] = useState<{
    id?: number;
    wasApproved: boolean;
    initial: Record<string, string>;
    farmerId: number | null;
  } | null>(null);
  const [previewData, setPreviewData] = useState<Record<string, string> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listSurveys(search, statusFilter);
      setRows(data);
    } catch {
      setError('تعذر تحميل سجلات المسح الزراعي.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const openForm = async (item?: SurveyListItem) => {
    try {
      if (item) {
        setBusyId(item.id);
        const loaded = await loadSurveyValues(item.id);
        setEditing({
          id: item.id,
          wasApproved: loaded.status === 'approved',
          initial: loaded.values,
          farmerId: loaded.farmerId,
        });
      } else {
        const defaults = await getSurveyDefaults();
        setEditing({
          wasApproved: false,
          initial: defaults,
          farmerId: null,
        });
      }
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'تعذر فتح الاستمارة.', true);
    } finally {
      setBusyId(null);
    }
  };

  const openPreview = async (id: number) => {
    setBusyId(id);
    try {
      const loaded = await loadSurveyValues(id);
      setPreviewData(loaded.values);
    } catch {
      onNotify('تعذر عرض الاستمارة.', true);
    } finally {
      setBusyId(null);
    }
  };

  const handleExport = async (id: number) => {
    setBusyId(id);
    try {
      await exportIndividualExcel({ surveyId: id });
      onNotify('تم تنزيل ملف Excel للاستمارة بنجاح.');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'تعذر تصدير الاستمارة إلى Excel.', true);
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (deleteTarget == null) return;
    const id = deleteTarget;
    setDeleteTarget(null);
    setBusyId(id);
    try {
      await deleteSurveyDraft(id);
      onNotify('تم حذف المسودة.');
      await reload();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'تعذر الحذف. يسمح بحذف المسودات فقط.', true);
    } finally {
      setBusyId(null);
    }
  };

  if (editing) {
    return (
      <SurveyFormEditor
        surveyId={editing.id}
        wasApproved={editing.wasApproved}
        initialValues={editing.initial}
        initialFarmerId={editing.farmerId}
        onCancel={() => setEditing(null)}
        onSaved={async (savedId) => {
          setEditing(null);
          onNotify(`تم حفظ الاستمارة رقم ${savedId} بنجاح.`);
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
          <h1 className="text-xl font-bold text-white">المسح الزراعي</h1>
          <p className="mt-1 text-sm text-white/85">
            إدارة الاستمارات الزراعية الميدانية (48 بندًا) والاعتماد وتصدير Excel
          </p>
        </div>
        <button
          type="button"
          onClick={() => void openForm()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#1D4E32] text-sm font-bold hover:bg-white/90 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>استمارة جديدة</span>
        </button>
      </div>

      <div className="bg-[#171B17] border border-[#262D26] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#8B968B] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="البحث بالاسم أو رقم الاستمارة أو الهاتف أو الموقع..."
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
            <p className="text-sm text-[#9BA69B]">لا توجد استمارات مطابقة حاليًا.</p>
            <button
              type="button"
              onClick={() => void openForm()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#245B3D] text-white text-sm font-medium hover:bg-[#1E5C34] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إنشاء أول استمارة</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto border border-[#262D26] rounded-xl">
            <table className="w-full text-right text-sm">
              <thead className="bg-[#121612] border-b border-[#262D26] text-xs font-semibold text-[#9BA69B]">
                <tr>
                  <th className="py-3 px-4 w-20">الرقم</th>
                  <th className="py-3 px-4">اسم المزارع</th>
                  <th className="py-3 px-4">الموقع</th>
                  <th className="py-3 px-4">الهاتف</th>
                  <th className="py-3 px-4">الحالة</th>
                  <th className="py-3 px-4 text-left">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222822]">
                {rows.map((r) => {
                  const loc = [r.governorate, r.district, r.village].filter(Boolean).join(' / ');
                  const approved = r.status === 'approved';
                  const isBusy = busyId === r.id;
                  return (
                    <tr key={r.id} className="hover:bg-[#1C221C] transition-colors">
                      <td className="py-3 px-4 font-mono-num tabular-nums text-[#C8D3C8] font-medium">
                        {r.id}
                      </td>
                      <td className="py-3 px-4 font-medium text-white">
                        {r.farmer_name || 'استمارة دون اسم'}
                      </td>
                      <td className="py-3 px-4 text-[#B7C2B7]">{loc || '—'}</td>
                      <td className="py-3 px-4 font-mono-num tabular-nums text-[#9BA69B]" dir="ltr">
                        {r.farmer_phone || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span className={approved ? 'text-[#69C781] font-semibold' : 'text-amber-300 font-medium'}>
                          {approved ? 'معتمدة' : 'مسودة'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void openPreview(r.id)}
                            title="معاينة"
                            className="p-2 rounded-lg text-[#9BA69B] hover:bg-[#222A22] hover:text-white transition-colors cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void openForm(r)}
                            title="تعديل"
                            className="p-2 rounded-lg text-[#9BA69B] hover:bg-[#222A22] hover:text-[#69C781] transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleExport(r.id)}
                            title="تصدير Excel"
                            className="p-2 rounded-lg text-[#9BA69B] hover:bg-[#222A22] hover:text-[#69C781] transition-colors cursor-pointer"
                          >
                            <FileSpreadsheet className="w-4 h-4" />
                          </button>
                          {!approved && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setDeleteTarget(r.id)}
                              title="حذف المسودة"
                              className="p-2 rounded-lg text-[#9BA69B] hover:bg-red-950/50 hover:text-red-400 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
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

      {previewData && (
        <SurveyPreviewModal values={previewData} onClose={() => setPreviewData(null)} />
      )}

      <ConfirmDialog
        open={deleteTarget != null}
        title="حذف المسودة"
        body="سيتم حذف بيانات الاستمارة التابعة لها، مع إبقاء سجل المزارع. لا يمكن التراجع عن الحذف."
        confirmLabel="حذف المسودة"
        danger
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

interface SurveyFormEditorProps {
  surveyId?: number;
  wasApproved: boolean;
  initialValues: Record<string, string>;
  initialFarmerId: number | null;
  onCancel: () => void;
  onSaved: (id: number) => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

function SurveyFormEditor({
  surveyId,
  wasApproved,
  initialValues,
  initialFarmerId,
  onCancel,
  onSaved,
  onNotify,
}: SurveyFormEditorProps) {
  const [values, setValues] = useState<Record<string, string>>(initialValues);
  const [step, setStep] = useState(0);
  const [farmerId, setFarmerId] = useState<number | null>(initialFarmerId);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [showFarmerPicker, setShowFarmerPicker] = useState(false);
  const [farmersList, setFarmersList] = useState<FarmerSummary[]>([]);
  const [farmerQuery, setFarmerQuery] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [confirmApproveModal, setConfirmApproveModal] = useState<boolean | null>(null);
  const [confirmLeaveModal, setConfirmLeaveModal] = useState(false);

  const isDirty = BASE_SURVEY_FIELDS.some(
    (f) => (values[f.k] ?? '') !== (initialValues[f.k] ?? ''),
  );

  const handleBack = () => {
    if (busy) return;
    if (isDirty) setConfirmLeaveModal(true);
    else onCancel();
  };

  const openFarmerPicker = async () => {
    try {
      const list = await listFarmers();
      setFarmersList(list);
      setFarmerQuery('');
      setShowFarmerPicker(true);
    } catch {
      onNotify('تعذر تحميل سجل المزارعين.', true);
    }
  };

  const selectFarmer = (f: FarmerSummary) => {
    setFarmerId(f.id);
    setValues((prev) => ({
      ...prev,
      '4': f.full_name,
      '5': f.phone ?? '',
      '2': f.governorate ?? '',
      '3': f.district ?? '',
      '6': f.isolation ?? '',
      '7': f.village ?? '',
    }));
    setErrors({});
    setShowFarmerPicker(false);
  };

  const updateVal = (k: string, v: string) => {
    setValues((prev) => ({ ...prev, [k]: v }));
    if (errors[k]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[k];
        return next;
      });
    }
  };

  const executeSave = async (approved: boolean) => {
    setBusy(true);
    try {
      const id = await saveSurvey(values, {
        id: surveyId,
        selectedFarmerId: farmerId,
        approved,
      });
      await onSaved(id);
    } catch (e) {
      onNotify(
        e instanceof Error
          ? e.message
          : 'تعذر الحفظ. لم تُحفظ تغييرات جزئية؛ راجع البيانات وحاول مجددًا.',
        true,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveClick = (approved: boolean) => {
    if (busy) return;
    const found = validateSurvey(values, approved);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      const firstInvalid = BASE_SURVEY_FIELDS.find((f) => found[f.k]);
      if (firstInvalid) setStep(firstInvalid.group);
      onNotify('راجع الحقول الموضحة باللون الأحمر.', true);
      return;
    }
    if (wasApproved) {
      setConfirmApproveModal(approved);
      return;
    }
    void executeSave(approved);
  };

  const groupFields = BASE_SURVEY_FIELDS.filter((f) => f.group === step);

  return (
    <div className="space-y-6">
      <div className="bg-[#171B17] border border-[#262D26] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white">
            {surveyId == null ? 'استمارة مسح زراعي جديدة' : `تعديل الاستمارة رقم ${surveyId}`}
          </h1>
          <p className="mt-1 text-xs text-[#9BA69B]">
            الخطوة {step + 1} من {SURVEY_GROUPS.length} — {SURVEY_GROUPS[step]}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => setShowPreview(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-xs font-medium text-[#EDF2ED] hover:bg-[#1D231D] cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            <span>معاينة</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleBack}
            className="px-3.5 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-xs font-medium text-[#EDF2ED] hover:bg-[#1D231D] cursor-pointer"
          >
            عودة للقائمة
          </button>
        </div>
      </div>

      <div className="bg-[#171B17] border border-[#262D26] rounded-2xl p-4">
        <div className="flex flex-wrap gap-1.5">
          {SURVEY_GROUPS.map((g, idx) => {
            const hasErr = BASE_SURVEY_FIELDS.some((f) => f.group === idx && errors[f.k]);
            return (
              <button
                key={g}
                type="button"
                onClick={() => setStep(idx)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  step === idx
                    ? 'bg-[#245B3D] text-white'
                    : hasErr
                    ? 'bg-red-950/50 text-red-300 border border-red-500/40'
                    : 'bg-[#111511] text-[#C8D3C8] hover:bg-[#1E251E]'
                }`}
              >
                {idx + 1}. {g}
              </button>
            );
          })}
        </div>
      </div>

      <div className="bg-[#171B17] border border-[#262D26] rounded-2xl p-6 space-y-5">
        {step === 0 && surveyId == null && (
          <div className="pb-4 border-b border-[#232923] flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void openFarmerPicker()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-sm font-medium text-[#EDF2ED] hover:bg-[#1D231D] cursor-pointer"
            >
              <UserCheck className="w-4 h-4 text-[#69C781]" />
              <span>
                {farmerId == null
                  ? 'اختيار مزارع مسجل (اختياري)'
                  : `مرتبط بالمزارع رقم ${farmerId}`}
              </span>
            </button>
            {farmerId != null && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setFarmerId(null)}
                className="text-xs text-red-400 hover:underline cursor-pointer"
              >
                إلغاء الربط وإنشاء سجل مزارع جديد عند الحفظ
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {groupFields.map((f) => (
            <SurveyFieldInput
              key={f.k}
              field={f}
              value={values[f.k] ?? ''}
              surveyId={surveyId}
              error={errors[f.k]}
              disabled={busy}
              onChange={(v) => updateVal(f.k, v)}
            />
          ))}
        </div>

        <div className="pt-5 border-t border-[#232923] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy || step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="px-4 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-sm font-medium text-[#EDF2ED] hover:bg-[#1D231D] disabled:opacity-40 cursor-pointer"
            >
              السابق
            </button>
            <button
              type="button"
              disabled={busy || step === SURVEY_GROUPS.length - 1}
              onClick={() => setStep((s) => Math.min(SURVEY_GROUPS.length - 1, s + 1))}
              className="px-4 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-sm font-medium text-[#EDF2ED] hover:bg-[#1D231D] disabled:opacity-40 cursor-pointer"
            >
              التالي
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSaveClick(false)}
              className="px-4 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-sm font-medium text-[#EDF2ED] hover:bg-[#1D231D] disabled:opacity-50 cursor-pointer"
            >
              حفظ مسودة
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSaveClick(true)}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#245B3D] text-white text-sm font-medium hover:bg-[#1E5C34] disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>حفظ واعتماد</span>
            </button>
          </div>
        </div>
      </div>

      {showFarmerPicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg bg-[#171B17] border border-[#2B342B] rounded-2xl p-5 flex flex-col max-h-[80vh]">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#232923]">
              <h3 className="text-base font-bold text-white">اختيار مزارع مسجل</h3>
              <button
                type="button"
                onClick={() => setShowFarmerPicker(false)}
                className="p-1.5 rounded-lg text-[#9BA69B] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="my-3 relative">
              <Search className="w-4 h-4 text-[#8B968B] absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={farmerQuery}
                onChange={(e) => setFarmerQuery(e.target.value)}
                placeholder="بحث بالاسم أو الهاتف أو المحافظة..."
                className="w-full pr-9 pl-3 py-2 rounded-xl bg-[#111511] border border-[#2B342B] text-sm text-[#EDF2ED]"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[#222822]">
              {farmersList
                .filter((f) => {
                  const q = farmerQuery.trim();
                  if (!q) return true;
                  return (
                    f.full_name.includes(q) ||
                    cleanStr(f.phone).includes(q) ||
                    cleanStr(f.governorate).includes(q) ||
                    cleanStr(f.district).includes(q)
                  );
                })
                .map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => selectFarmer(f)}
                    className="w-full text-right py-3 px-2 hover:bg-[#1C221C] transition-colors cursor-pointer"
                  >
                    <div className="text-sm font-medium text-white">{f.full_name}</div>
                    <div className="text-xs text-[#9BA69B] mt-0.5 font-mono-num">
                      {[f.phone, f.governorate, f.district].filter(Boolean).join(' · ') || `سجل رقم ${f.id}`}
                    </div>
                  </button>
                ))}
              {farmersList.length === 0 && (
                <p className="py-8 text-center text-sm text-[#9BA69B]">لا يوجد مزارعون مسجلون بعد.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {showPreview && <SurveyPreviewModal values={values} onClose={() => setShowPreview(false)} />}

      <ConfirmDialog
        open={confirmApproveModal !== null}
        title="تعديل استمارة معتمدة"
        body={
          confirmApproveModal
            ? 'سيتم حفظ التعديلات على السجل المعتمد.'
            : 'سيتم إرجاع الاستمارة إلى حالة المسودة.'
        }
        onConfirm={() => {
          const mode = Boolean(confirmApproveModal);
          setConfirmApproveModal(null);
          void executeSave(mode);
        }}
        onCancel={() => setConfirmApproveModal(null)}
      />

      <ConfirmDialog
        open={confirmLeaveModal}
        title="مغادرة الاستمارة"
        body="هناك تغييرات غير محفوظة. هل تريد المغادرة دون حفظ؟"
        confirmLabel="مغادرة دون حفظ"
        danger
        onConfirm={() => {
          setConfirmLeaveModal(false);
          onCancel();
        }}
        onCancel={() => setConfirmLeaveModal(false)}
      />
    </div>
  );
}

function SurveyFieldInput({
  field,
  value,
  surveyId,
  error,
  disabled,
  onChange,
}: {
  field: SurveyFieldSpec;
  value: string;
  surveyId?: number;
  error?: string;
  disabled: boolean;
  onChange: (v: string) => void;
}) {
  const isMultiline = ['10', '28', '41', '42', '43', '44'].includes(field.k);

  if (field.k === '1') {
    return (
      <div>
        <label className="block text-xs font-semibold text-[#C8D3C8] mb-1.5">{field.label}</label>
        <div className="px-3.5 py-2.5 rounded-xl border border-[#262D26] bg-[#111511] text-sm text-[#9BA69B] font-mono-num">
          {surveyId ?? 'يُولّد تلقائيًا عند الحفظ'}
        </div>
      </div>
    );
  }

  return (
    <div className={isMultiline ? 'md:col-span-2' : ''}>
      <label className="block text-xs font-semibold text-[#C8D3C8] mb-1.5">{field.label}</label>

      {field.options && !field.other ? (
        <select
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full px-3.5 py-2.5 rounded-xl border text-sm bg-[#111511] text-[#EDF2ED] focus:outline-none ${
            error ? 'border-red-500' : 'border-[#2B342B] focus:border-[#4B9B64]'
          }`}
        >
          <option value="">بدون قيمة</option>
          {field.options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      ) : field.options && field.other ? (
        <div className="space-y-1.5">
          <input
            type="text"
            dir="rtl"
            list={`opts-${field.k}`}
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            placeholder="اختر من القائمة أو اكتب قيمة أخرى"
            className={`w-full px-3.5 py-2.5 rounded-xl border text-sm bg-[#111511] text-[#EDF2ED] placeholder-[#6B766B] text-right focus:outline-none ${
              error ? 'border-red-500' : 'border-[#2B342B] focus:border-[#4B9B64]'
            }`}
          />
          <datalist id={`opts-${field.k}`}>
            {field.options.map((opt) => (
              <option key={opt} value={opt} />
            ))}
          </datalist>
        </div>
      ) : isMultiline ? (
        <textarea
          rows={3}
          dir="rtl"
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full px-3.5 py-2.5 rounded-xl border text-sm bg-[#111511] text-[#EDF2ED] text-right focus:outline-none ${
            error ? 'border-red-500' : 'border-[#2B342B] focus:border-[#4B9B64]'
          }`}
        />
      ) : (
        <input
          type="text"
          inputMode={field.typ === 'number' ? 'decimal' : field.k === '5' ? 'tel' : 'text'}
          dir={field.typ === 'number' || field.k === '5' ? 'ltr' : 'rtl'}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full px-3.5 py-2.5 rounded-xl border text-sm bg-[#111511] text-[#EDF2ED] focus:outline-none ${
            field.typ === 'number' || field.k === '5' ? 'font-mono-num text-left' : 'text-right'
          } ${error ? 'border-red-500' : 'border-[#2B342B] focus:border-[#4B9B64]'}`}
        />
      )}

      {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
    </div>
  );
}

function SurveyPreviewModal({ values, onClose }: { values: Record<string, string>; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true">
      <div dir="rtl" className="w-full max-w-2xl bg-[#171B17] border border-[#2B342B] rounded-2xl p-6 flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between pb-3 border-b border-[#232923]">
          <div>
            <h3 className="text-base font-bold text-white">معاينة الاستمارة</h3>
            <p className="text-xs text-[#9BA69B] mt-0.5">معاينة داخل التطبيق — ليست ملف PDF</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#9BA69B] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto mt-4 space-y-6 text-right">
          {SURVEY_GROUPS.map((g, idx) => (
            <div key={g}>
              <h4 className="text-sm font-bold text-[#69C781] pb-2 border-b border-[#232923]">{g}</h4>
              <dl className="divide-y divide-[#222822]">
                {BASE_SURVEY_FIELDS.filter((f) => f.group === idx).map((f) => (
                  <div key={f.k} className="py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
                    <dt className="text-[#9BA69B] font-medium">{f.label}</dt>
                    <dd className="sm:col-span-2 text-white">
                      {cleanStr(values[f.k]) || <span className="text-[#6B766B]">غير مسجل</span>}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
