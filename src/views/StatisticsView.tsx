import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Filter,
  RefreshCw,
} from 'lucide-react';
import type { StatisticsFilter, StatisticsSnapshot } from '../types/agri';
import { loadStatistics, loadStatisticsMetadata, periodBounds } from '../db/agriDb';
import { exportMonthlyExcel } from '../services/excelExport';

interface StatisticsViewProps {
  onNotify: (msg: string, isError?: boolean) => void;
}

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

function formatNum(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/\.?0+$/, '');
}

export function StatisticsView({ onNotify }: StatisticsViewProps) {
  const now = new Date();
  const [filter, setFilter] = useState<StatisticsFilter>({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    governorate: '',
    district: '',
    indicator: '',
  });
  const [meta, setMeta] = useState<{
    governorates: string[];
    districtsByGov: Record<string, string[]>;
    indicators: string[];
  }>({ governorates: [], districtsByGov: {}, indicators: [] });

  const [snapshot, setSnapshot] = useState<StatisticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async (currentFilter: StatisticsFilter) => {
    setLoading(true);
    setError(null);
    try {
      const metaRes = await loadStatisticsMetadata();
      setMeta(metaRes);

      const nextFilter = { ...currentFilter };
      if (nextFilter.governorate && !metaRes.governorates.includes(nextFilter.governorate)) {
        nextFilter.governorate = '';
        nextFilter.district = '';
      }
      const validDistricts = nextFilter.governorate ? metaRes.districtsByGov[nextFilter.governorate] ?? [] : [];
      if (nextFilter.district && !validDistricts.includes(nextFilter.district)) {
        nextFilter.district = '';
      }
      if (nextFilter.indicator && !metaRes.indicators.includes(nextFilter.indicator)) {
        nextFilter.indicator = '';
      }

      if (
        nextFilter.governorate !== currentFilter.governorate ||
        nextFilter.district !== currentFilter.district ||
        nextFilter.indicator !== currentFilter.indicator
      ) {
        setFilter(nextFilter);
      }

      const snap = await loadStatistics(nextFilter);
      setSnapshot(snap);
    } catch {
      setError('تعذر تحميل الإحصائيات الشهرية.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(filter);
  }, [filter, loadData]);

  const shiftMonth = (delta: number) => {
    setFilter((prev) => {
      const d = new Date(prev.year, prev.month - 1 + delta, 1);
      return { ...prev, year: d.getFullYear(), month: d.getMonth() + 1 };
    });
  };

  const handleExport = async () => {
    if (!snapshot) return;
    setExporting(true);
    try {
      await exportMonthlyExcel(snapshot);
      onNotify('تم إنشاء وتنزيل مصنف الإحصائيات الشهري (.xlsx) بنجاح.');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'تعذر تصدير ملف الإحصائيات.', true);
    } finally {
      setExporting(false);
    }
  };

  const districts = filter.governorate ? meta.districtsByGov[filter.governorate] ?? [] : [];
  const { period } = periodBounds(filter.year, filter.month);
  const monthLabel = `${ARABIC_MONTHS[filter.month - 1] ?? ''} ${filter.year}`;

  return (
    <div className="space-y-6">
      <div className="bg-[#171B17] border border-[#262D26] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white">التقارير الشهرية والإحصائيات</h1>
          <p className="mt-1 text-sm text-[#9BA69B]">
            إحصائيات حية بالتوقيت المحلي حتى نهاية الشهر المحدد، دون تحويل عشوائي بين وحدات القياس.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadData(filter)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-sm font-medium text-[#EDF2ED] hover:bg-[#1D231D] cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>

          <button
            type="button"
            disabled={loading || exporting || !snapshot}
            onClick={() => void handleExport()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#245B3D] text-white text-sm font-medium hover:bg-[#1E5C34] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>{exporting ? 'جاري التجهيز...' : 'تصدير التقرير الشهري (.xlsx)'}</span>
          </button>
        </div>
      </div>

      {/* Month & Cascading Filters */}
      <div className="bg-[#171B17] border border-[#262D26] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#232923]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="الشهر السابق"
              className="p-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-[#EDF2ED] hover:bg-[#1D231D] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <div className="px-4 py-1.5 rounded-xl bg-[#111511] border border-[#262D26] text-sm font-bold text-white min-w-[170px] text-center">
              <span>{monthLabel}</span>
              <span className="mr-2 text-xs font-mono-num text-[#9BA69B]">({period})</span>
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="الشهر التالي"
              className="p-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-[#EDF2ED] hover:bg-[#1D231D] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-[#9BA69B]">
            <Filter className="w-3.5 h-3.5" />
            <span>تصفية النتائج</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#C8D3C8] mb-1.5">المحافظة</label>
            <select
              value={filter.governorate}
              onChange={(e) =>
                setFilter((prev) => ({
                  ...prev,
                  governorate: e.target.value,
                  district: '',
                }))
              }
              className="w-full px-3 py-2 rounded-xl border border-[#2B342B] bg-[#111511] text-sm text-[#EDF2ED] focus:outline-none focus:border-[#4B9B64]"
            >
              <option value="">جميع المحافظات</option>
              {meta.governorates.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#C8D3C8] mb-1.5">المديرية</label>
            <select
              value={filter.district}
              disabled={!filter.governorate}
              onChange={(e) => setFilter((prev) => ({ ...prev, district: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-[#2B342B] bg-[#111511] text-sm text-[#EDF2ED] disabled:opacity-50 focus:outline-none focus:border-[#4B9B64]"
            >
              <option value="">{filter.governorate ? 'جميع المديريات' : 'اختر المحافظة أولًا'}</option>
              {districts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#C8D3C8] mb-1.5">المؤشر (للتقارير الفنية)</label>
            <select
              value={filter.indicator}
              onChange={(e) => setFilter((prev) => ({ ...prev, indicator: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-[#2B342B] bg-[#111511] text-sm text-[#EDF2ED] focus:outline-none focus:border-[#4B9B64]"
            >
              <option value="">جميع المؤشرات</option>
              {meta.indicators.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {loading && !snapshot ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-28 rounded-2xl bg-[#171B17] border border-[#262D26] animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="bg-[#171B17] border border-red-500/40 rounded-2xl p-6 text-center text-sm text-red-400 space-y-3">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => void loadData(filter)}
            className="px-4 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-[#EDF2ED] text-sm font-medium hover:bg-[#1D231D] cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      ) : snapshot ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[#1E5C34] rounded-2xl p-5 text-white">
              <div className="text-xs font-medium text-white/80">التقارير الفنية المعتمدة (خلال الشهر)</div>
              <div className="mt-2 text-3xl font-bold font-mono-num tabular-nums">
                {snapshot.reportCount}
              </div>
            </div>
            <div className="bg-[#171B17] border border-[#262D26] rounded-2xl p-5">
              <div className="text-xs font-medium text-[#9BA69B]">المزارعون ذوو استمارة معتمدة (حتى نهاية الشهر)</div>
              <div className="mt-2 text-3xl font-bold text-white font-mono-num tabular-nums">
                {snapshot.farmers}
              </div>
            </div>
            <div className="bg-[#171B17] border border-[#262D26] rounded-2xl p-5">
              <div className="text-xs font-medium text-[#9BA69B]">المزارعون بمساحة حيازة مسجلة</div>
              <div className="mt-2 text-3xl font-bold text-white font-mono-num tabular-nums">
                {snapshot.holdingCount}
              </div>
            </div>
          </div>

          {/* 1. Technical Achievements */}
          <section className="bg-[#171B17] border border-[#262D26] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-white">الإنجازات الفنية خلال الشهر</h2>
              <span className="text-xs text-[#9BA69B] font-mono-num">{snapshot.reports.length} بند</span>
            </div>

            {snapshot.reports.length === 0 ? (
              <div className="py-8 text-center text-sm text-[#9BA69B] flex flex-col items-center gap-2">
                <BarChart3 className="w-7 h-7 text-[#425042]" />
                <p>لا توجد تقارير فنية معتمدة ضمن نطاق التصفية المحدد لهذا الشهر.</p>
              </div>
            ) : (
              <div className="overflow-x-auto border border-[#262D26] rounded-xl">
                <table className="w-full text-right text-sm">
                  <thead className="bg-[#121612] border-b border-[#262D26] text-xs font-semibold text-[#9BA69B]">
                    <tr>
                      <th className="py-2.5 px-3">المحافظة / المديرية</th>
                      <th className="py-2.5 px-3">العزلة / القرية</th>
                      <th className="py-2.5 px-3">المؤشر</th>
                      <th className="py-2.5 px-3">وحدة القياس</th>
                      <th className="py-2.5 px-3">عدد التقارير</th>
                      <th className="py-2.5 px-3">إجمالي المنجز</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222822]">
                    {snapshot.reports.map((r, idx) => (
                      <tr key={idx} className="hover:bg-[#1C221C]">
                        <td className="py-2.5 px-3 font-medium text-white">
                          {[r.governorate, r.district].filter(Boolean).join(' · ')}
                        </td>
                        <td className="py-2.5 px-3 text-[#B7C2B7]">
                          {[r.isolation, r.village].filter(Boolean).join(' / ') || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-[#DCE6DC]">{r.indicator}</td>
                        <td className="py-2.5 px-3 text-[#9BA69B]">{r.unit}</td>
                        <td className="py-2.5 px-3 font-mono-num tabular-nums text-[#C8D3C8]">{r.report_count}</td>
                        <td className="py-2.5 px-3 font-mono-num tabular-nums font-semibold text-[#69C781]">
                          {formatNum(r.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 2. Survey Metrics */}
          <section className="bg-[#171B17] border border-[#262D26] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-white">مؤشرات المسح الزراعي (أحدث استمارة معتمدة لكل مزارع)</h2>
              <span className="text-xs text-[#9BA69B] font-mono-num">{snapshot.metrics.length} مقياس</span>
            </div>

            {snapshot.metrics.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#9BA69B]">لا توجد بيانات مسح معتمدة مطابقة للتصفية.</p>
            ) : (
              <div className="overflow-x-auto border border-[#262D26] rounded-xl">
                <table className="w-full text-right text-sm">
                  <thead className="bg-[#121612] border-b border-[#262D26] text-xs font-semibold text-[#9BA69B]">
                    <tr>
                      <th className="py-2.5 px-3">المقياس</th>
                      <th className="py-2.5 px-3">الفئة / الصنف</th>
                      <th className="py-2.5 px-3">وحدة القياس</th>
                      <th className="py-2.5 px-3">الإجمالي</th>
                      <th className="py-2.5 px-3">القيم المسجلة</th>
                      <th className="py-2.5 px-3">عدد المزارعين</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222822]">
                    {snapshot.metrics.map((m, idx) => (
                      <tr key={idx} className="hover:bg-[#1C221C]">
                        <td className="py-2.5 px-3 font-medium text-white">{m.metric}</td>
                        <td className="py-2.5 px-3 text-[#DCE6DC]">{m.category}</td>
                        <td className="py-2.5 px-3 text-[#9BA69B]">{m.unit}</td>
                        <td className="py-2.5 px-3 font-mono-num tabular-nums font-semibold text-[#69C781]">
                          {formatNum(m.total)}
                        </td>
                        <td className="py-2.5 px-3 font-mono-num tabular-nums text-[#B7C2B7]">{m.value_count}</td>
                        <td className="py-2.5 px-3 font-mono-num tabular-nums text-[#B7C2B7]">{m.farmer_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 3. Challenges */}
          <section className="bg-[#171B17] border border-[#262D26] rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-bold text-white">المعوقات المسجلة حسب القطاع</h2>
            {snapshot.challenges.length === 0 ? (
              <p className="py-4 text-center text-sm text-[#9BA69B]">لا توجد معوقات مسجلة في الاستمارات المعتمدة.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {snapshot.challenges.map((c) => (
                  <div key={c.category} className="p-4 rounded-xl border border-[#262D26] bg-[#111511]">
                    <div className="text-xs font-medium text-[#9BA69B]">{c.category}</div>
                    <div className="mt-2 text-2xl font-bold text-white font-mono-num tabular-nums">
                      {c.farmer_count}
                    </div>
                    <div className="mt-1 text-xs text-[#9BA69B]">مزارع سجل معوقات</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
