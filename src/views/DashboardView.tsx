import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckSquare,
  ChevronLeft,
  ClipboardList,
  CloudUpload,
  FileEdit,
  FileText,
  Leaf,
  RefreshCw,
  Settings,
  Users,
} from 'lucide-react';
import type { DashboardCounts } from '../types/agri';
import { getDashboardCounts } from '../db/agriDb';

export type NavSection =
  | 'dashboard'
  | 'surveys'
  | 'farmers'
  | 'reports'
  | 'statistics'
  | 'backup'
  | 'office'
  | 'license';

interface DashboardViewProps {
  onNavigate: (section: NavSection) => void;
}

export function DashboardView({ onNavigate }: DashboardViewProps) {
  const [counts, setCounts] = useState<DashboardCounts | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getDashboardCounts();
      setCounts(data);
    } catch {
      setError('تعذر تحميل المؤشرات من قاعدة البيانات المحلية.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const metrics = [
    {
      label: 'سجلات المزارعين',
      value: counts?.farmers ?? 0,
      icon: Users,
    },
    {
      label: 'الاستمارات المعتمدة',
      value: counts?.approvedSurveys ?? 0,
      icon: CheckSquare,
    },
    {
      label: 'التقارير المعتمدة',
      value: counts?.approvedReports ?? 0,
      icon: FileText,
    },
    {
      label: 'إجمالي المسودات',
      value: (counts?.draftSurveys ?? 0) + (counts?.draftReports ?? 0),
      icon: FileEdit,
    },
  ];

  const modules: Array<{
    id: NavSection;
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'surveys',
      title: 'المسح الزراعي',
      subtitle: 'إدارة الاستمارات الزراعية',
      icon: ClipboardList,
    },
    {
      id: 'farmers',
      title: 'سجل المزارعين',
      subtitle: 'استعراض بيانات المزارعين',
      icon: Users,
    },
    {
      id: 'reports',
      title: 'التقارير الفنية',
      subtitle: 'الأنشطة الميدانية والصور وPDF',
      icon: FileText,
    },
    {
      id: 'statistics',
      title: 'التقارير الشهرية والإحصائيات',
      subtitle: 'المؤشرات والتقارير وتصدير Excel',
      icon: BarChart3,
    },
    {
      id: 'backup',
      title: 'إدارة البيانات',
      subtitle: 'النسخ الاحتياطي المشفر والاستعادة',
      icon: CloudUpload,
    },
    {
      id: 'office',
      title: 'إعدادات المكتب',
      subtitle: 'الشعارات والترويسات والمسؤولون',
      icon: Settings,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Emerald Summary Card matching mobile screenshots */}
      <section className="rounded-[20px] bg-gradient-to-br from-[#266141] to-[#1D4E32] p-5 sm:p-6 text-white shadow-sm">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/20">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <Leaf className="w-6 h-6 text-white shrink-0" />
              <h1 className="text-lg sm:text-xl font-bold text-white">لوحة المعلومات الزراعية</h1>
            </div>
            <p className="text-xs sm:text-sm text-white/85">
              إدارة المسح والتنمية والأنشطة الميدانية
            </p>
          </div>

          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            title="تحديث المؤشرات"
            aria-label="تحديث المؤشرات"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors disabled:opacity-50 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {error ? (
          <div className="mt-4 p-4 rounded-xl bg-black/25 text-sm text-red-100 flex items-center justify-between gap-4">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void load()}
              className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium text-white cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : (
          <div className="pt-5 grid grid-cols-2 lg:grid-cols-4 gap-y-6 gap-x-4 text-center">
            {metrics.map((m) => {
              const Icon = m.icon;
              return (
                <div key={m.label} className="flex flex-col items-center justify-center gap-1.5">
                  <Icon className="w-5 h-5 text-white/85" />
                  <div className="text-2xl sm:text-3xl font-bold text-white tabular-nums font-mono-num">
                    {loading && !counts ? '—' : m.value}
                  </div>
                  <div className="text-xs text-white/85">{m.label}</div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modules List/Grid matching screenshots */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base sm:text-lg font-bold text-[#EDF2ED]">وحدات النظام</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {modules.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => onNavigate(mod.id)}
                className="group w-full text-right bg-[#171B17] border border-[#252B25] rounded-[18px] p-4 hover:bg-[#1D231D] hover:border-[#344234] transition-colors flex items-center gap-4 cursor-pointer"
              >
                <div className="w-12 h-12 rounded-full bg-[#1E5C34] text-white flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-[15px] font-bold text-white group-hover:text-[#7AD691] transition-colors">
                    {mod.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#9BA69B] truncate">{mod.subtitle}</p>
                </div>
                <ChevronLeft className="w-5 h-5 text-[#9BA69B] group-hover:text-white transition-colors shrink-0" />
              </button>
            );
          })}
        </div>
      </section>

      <footer className="bg-[#171B17] border border-[#252B25] rounded-xl py-3.5 px-4 text-center text-xs text-[#9BA69B]">
        برمجة وتطوير المهندس نجم الدين الشعبي
      </footer>
    </div>
  );
}
