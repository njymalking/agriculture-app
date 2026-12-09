import React, { useCallback, useEffect, useState } from 'react';
import { FileSpreadsheet, RefreshCw, Search, Users } from 'lucide-react';
import type { FarmerSummary } from '../types/agri';
import { cleanStr } from '../data/fieldSpec';
import { listFarmers } from '../db/agriDb';
import { exportIndividualExcel } from '../services/excelExport';

interface FarmersViewProps {
  onNotify: (msg: string, isError?: boolean) => void;
}

export function FarmersView({ onNotify }: FarmersViewProps) {
  const [rows, setRows] = useState<FarmerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listFarmers();
      setRows(data);
    } catch {
      setError('تعذر تحميل سجل المزارعين.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleExport = async (id: number) => {
    setBusyId(id);
    try {
      await exportIndividualExcel({ farmerId: id });
      onNotify('تم حفظ تقرير المزارع بصيغة Excel بنجاح.');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'تعذر تصدير تقرير المزارع.', true);
    } finally {
      setBusyId(null);
    }
  };

  const filtered = rows.filter((r) => {
    const q = search.trim();
    if (!q) return true;
    return (
      String(r.id).includes(q) ||
      r.full_name.includes(q) ||
      cleanStr(r.phone).includes(q) ||
      cleanStr(r.governorate).includes(q) ||
      cleanStr(r.district).includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="bg-[#171B17] border border-[#262D26] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white">سجل المزارعين</h1>
          <p className="mt-1 text-sm text-[#9BA69B]">
            تصدير Excel يضم أحدث استمارة معتمدة للمزارع (أو أحدث مسودة إذا لم توجد معتمدة)، مع سجل استماراته.
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void load()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-sm font-medium text-[#EDF2ED] hover:bg-[#1D231D] cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>تحديث</span>
        </button>
      </div>

      <div className="bg-[#171B17] border border-[#262D26] rounded-2xl p-5 space-y-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#8B968B] absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم أو الرقم أو الهاتف أو الموقع..."
            className="w-full pr-10 pl-4 py-2 rounded-xl bg-[#111511] border border-[#2B342B] text-sm text-[#EDF2ED] placeholder-[#7B867B] focus:outline-none focus:border-[#4B9B64]"
          />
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
              onClick={() => void load()}
              className="px-4 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-[#EDF2ED] text-sm font-medium hover:bg-[#1D231D] cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#9BA69B] flex flex-col items-center gap-2">
            <Users className="w-8 h-8 text-[#425042]" />
            <p>لا توجد سجلات مزارعين مطابقة.</p>
          </div>
        ) : (
          <div className="overflow-x-auto border border-[#262D26] rounded-xl">
            <table className="w-full text-right text-sm">
              <thead className="bg-[#121612] border-b border-[#262D26] text-xs font-semibold text-[#9BA69B]">
                <tr>
                  <th className="py-3 px-4 w-20">المعرف</th>
                  <th className="py-3 px-4">الاسم الكامل</th>
                  <th className="py-3 px-4">الهاتف</th>
                  <th className="py-3 px-4">المحافظة / المديرية</th>
                  <th className="py-3 px-4 text-left">تصدير</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222822]">
                {filtered.map((r) => {
                  const place = [r.governorate, r.district].filter(Boolean).join(' · ');
                  return (
                    <tr key={r.id} className="hover:bg-[#1C221C] transition-colors">
                      <td className="py-3 px-4 font-mono-num tabular-nums text-[#C8D3C8]">{r.id}</td>
                      <td className="py-3 px-4 font-medium text-white">{r.full_name}</td>
                      <td className="py-3 px-4 font-mono-num tabular-nums text-[#9BA69B]" dir="ltr">
                        {r.phone || '—'}
                      </td>
                      <td className="py-3 px-4 text-[#B7C2B7]">{place || '—'}</td>
                      <td className="py-3 px-4 text-left">
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => void handleExport(r.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#2F3B2F] bg-[#111511] text-xs font-medium text-[#EDF2ED] hover:bg-[#1E5C34] hover:border-[#245B3D] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>تصدير Excel</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
