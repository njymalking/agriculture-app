import React, { useCallback, useEffect, useState } from 'react';
import { Image as ImageIcon, Save, Trash2, Upload } from 'lucide-react';
import { imageDataUri, prepareUploadedImage } from '../data/fieldSpec';
import { getOfficeSettings, saveOfficeSettings } from '../db/agriDb';

interface OfficeViewProps {
  onNotify: (msg: string, isError?: boolean) => void;
}

type LogoSlot = 'right_logo' | 'center_logo' | 'left_logo';

export function OfficeView({ onNotify }: OfficeViewProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [rightHeader, setRightHeader] = useState('');
  const [leftHeader, setLeftHeader] = useState('');
  const [defaultSurveyor, setDefaultSurveyor] = useState('');
  const [defaultDirector, setDefaultDirector] = useState('');
  const [logos, setLogos] = useState<Record<LogoSlot, Uint8Array | null>>({
    right_logo: null,
    center_logo: null,
    left_logo: null,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const s = await getOfficeSettings();
      setRightHeader(s.right_header ?? '');
      setLeftHeader(s.left_header ?? '');
      setDefaultSurveyor(s.default_surveyor ?? '');
      setDefaultDirector(s.default_executive_director ?? '');
      setLogos({
        right_logo: s.right_logo,
        center_logo: s.center_logo,
        left_logo: s.left_logo,
      });
    } catch {
      setError('تعذر تحميل إعدادات المكتب.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleLogoUpload = async (slot: LogoSlot, file: File | null) => {
    if (!file) return;
    try {
      const prepared = await prepareUploadedImage(file);
      setLogos((prev) => ({ ...prev, [slot]: prepared.bytes }));
      onNotify('تم تجهيز الشعار. اضغط حفظ الإعدادات لاعتماده.');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'تعذر قراءة الشعار.', true);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveOfficeSettings({
        right_header: rightHeader,
        left_header: leftHeader,
        default_surveyor: defaultSurveyor,
        default_executive_director: defaultDirector,
        right_logo: logos.right_logo,
        center_logo: logos.center_logo,
        left_logo: logos.left_logo,
      });
      onNotify('تم حفظ إعدادات المكتب والشعارات بنجاح.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ الإعدادات.', true);
    } finally {
      setSaving(false);
    }
  };

  const logoSlots: Array<{ key: LogoSlot; label: string }> = [
    { key: 'right_logo', label: 'الشعار الأيمن' },
    { key: 'center_logo', label: 'الشعار الأوسط' },
    { key: 'left_logo', label: 'الشعار الأيسر' },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-[#171B17] border border-[#262D26] rounded-2xl p-5">
        <h1 className="text-xl font-bold text-white">إعدادات المكتب والترويسة الرسمية</h1>
        <p className="mt-1 text-sm text-[#9BA69B]">
          تُطبّق هذه الترويسات والشعارات تلقائيًا على التقارير الفنية الجديدة، كما تُستخدم أسماء المسؤولين كقيم افتراضية في الاستمارات الجديدة.
        </p>
      </div>

      {loading ? (
        <div className="bg-[#171B17] border border-[#262D26] rounded-2xl p-6 space-y-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-14 rounded-xl bg-[#1D231D] animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="bg-[#171B17] border border-red-500/40 rounded-2xl p-6 text-center text-sm text-red-400 space-y-3">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="px-4 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-[#EDF2ED] text-sm font-medium hover:bg-[#1D231D] cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
          <section className="bg-[#171B17] border border-[#262D26] rounded-2xl p-6 space-y-5">
            <h2 className="text-base font-bold text-white">الترويسة والأسماء الافتراضية</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#C8D3C8] mb-1.5">الترويسة اليمنى</label>
                <textarea
                  rows={3}
                  dir="rtl"
                  maxLength={500}
                  value={rightHeader}
                  onChange={(e) => setRightHeader(e.target.value)}
                  placeholder="مثال: الجمهورية اليمنية&#10;وزارة الزراعة والري"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#111511] border border-[#2B342B] text-sm text-[#EDF2ED] placeholder-[#6B766B] text-right focus:outline-none focus:border-[#4B9B64]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#C8D3C8] mb-1.5">الترويسة اليسرى</label>
                <textarea
                  rows={3}
                  dir="rtl"
                  maxLength={500}
                  value={leftHeader}
                  onChange={(e) => setLeftHeader(e.target.value)}
                  placeholder="مثال: الجمعية التعاونية الزراعية"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#111511] border border-[#2B342B] text-sm text-[#EDF2ED] placeholder-[#6B766B] text-right focus:outline-none focus:border-[#4B9B64]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#C8D3C8] mb-1.5">اسم الماسح الافتراضي</label>
                <input
                  type="text"
                  dir="rtl"
                  maxLength={500}
                  value={defaultSurveyor}
                  onChange={(e) => setDefaultSurveyor(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#111511] border border-[#2B342B] text-sm text-[#EDF2ED] text-right focus:outline-none focus:border-[#4B9B64]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#C8D3C8] mb-1.5">
                  المدير التنفيذي للجمعية الافتراضي
                </label>
                <input
                  type="text"
                  dir="rtl"
                  maxLength={500}
                  value={defaultDirector}
                  onChange={(e) => setDefaultDirector(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#111511] border border-[#2B342B] text-sm text-[#EDF2ED] text-right focus:outline-none focus:border-[#4B9B64]"
                />
              </div>
            </div>
          </section>

          <section className="bg-[#171B17] border border-[#262D26] rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-base font-bold text-white">الشعارات الرسمية (JPEG / PNG — بحد أقصى 500 كيلوبايت)</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {logoSlots.map((slot) => {
                const bytes = logos[slot.key];
                const uri = bytes && bytes.length > 0 ? imageDataUri(bytes) : null;
                return (
                  <div
                    key={slot.key}
                    className="p-4 rounded-xl border border-[#262D26] bg-[#111511] flex flex-col items-center gap-3"
                  >
                    <div className="text-xs font-bold text-[#DCE6DC]">{slot.label}</div>
                    <div className="w-full h-28 rounded-xl bg-white border border-[#2B342B] flex items-center justify-center overflow-hidden p-2">
                      {uri ? (
                        <img src={uri} alt={slot.label} className="max-h-full max-w-full object-contain" />
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-slate-400 text-xs">
                          <ImageIcon className="w-6 h-6" />
                          <span>لا يوجد شعار</span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 w-full justify-center">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#2F3B2F] bg-[#171B17] text-xs font-medium text-[#EDF2ED] hover:bg-[#1D231D] cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>رفع صورة</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0] ?? null;
                            e.target.value = '';
                            void handleLogoUpload(slot.key, f);
                          }}
                        />
                      </label>
                      {bytes && bytes.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setLogos((prev) => ({ ...prev, [slot.key]: null }))}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-red-500/40 bg-red-950/30 text-xs font-medium text-red-300 hover:bg-red-950/50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>إزالة</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#245B3D] text-white text-sm font-medium hover:bg-[#1E5C34] disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'جاري الحفظ...' : 'حفظ الإعدادات'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
