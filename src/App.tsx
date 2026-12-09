import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  DatabaseBackup,
  FileText,
  Home,
  LayoutDashboard,
  Lock,
  Menu,
  Settings,
  ShieldCheck,
  Sprout,
  Users,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AuthLicenseGate, LicenseSecuritySection } from './views/AuthLicenseGate';
import { DashboardView, type NavSection } from './views/DashboardView';
import { SurveysView } from './views/SurveysView';
import { FarmersView } from './views/FarmersView';
import { ReportsView } from './views/ReportsView';
import { StatisticsView } from './views/StatisticsView';
import { BackupView } from './views/BackupView';
import { OfficeView } from './views/OfficeView';
import type { AuthGateStatus } from './services/licenseAuth';

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'لوحة المعلومات', icon: LayoutDashboard },
  { id: 'surveys', label: 'المسح الزراعي', icon: ClipboardList },
  { id: 'farmers', label: 'سجل المزارعين', icon: Users },
  { id: 'reports', label: 'التقارير الفنية', icon: FileText },
  { id: 'statistics', label: 'الإحصائيات الشهرية', icon: BarChart3 },
  { id: 'backup', label: 'النسخ الاحتياطي المشفر', icon: DatabaseBackup },
  { id: 'office', label: 'إعدادات المكتب', icon: Settings },
  { id: 'license', label: 'الترخيص والمصادقة', icon: ShieldCheck },
];

function AgriWorkspace({
  authStatus,
  lockSession,
  refreshAuth,
}: {
  authStatus: AuthGateStatus;
  lockSession: () => void;
  refreshAuth: () => Promise<void>;
}) {
  const [section, setSection] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ id: number; msg: string; isError: boolean } | null>(null);

  const notify = useCallback((msg: string, isError = false) => {
    setToast({ id: Date.now(), msg, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const currentNav = NAV_ITEMS.find((n) => n.id === section) ?? NAV_ITEMS[0];

  const handleSelectSection = (next: NavSection) => {
    setSection(next);
    setMobileMenuOpen(false);
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#0E120E] text-[#EDF2ED] flex flex-col">
      {/* Top 3-zone header matching screenshot top bar */}
      <header className="sticky top-0 z-30 h-16 bg-[#19241A] border-b border-[#253025] px-4 lg:px-6 flex items-center justify-between gap-4">
        {/* Zone 1: Brand + Mobile toggle */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="فتح القائمة"
            className="lg:hidden p-2 rounded-xl border border-[#2B382B] text-[#EDF2ED] hover:bg-[#223023] cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => handleSelectSection('dashboard')}
            className="flex items-center gap-2.5 text-right cursor-pointer"
          >
            <span className="text-lg font-bold text-white whitespace-nowrap">النظام الزراعي</span>
          </button>
        </div>

        {/* Zone 2: Active Page Title */}
        <div className="hidden sm:block text-sm font-medium text-[#B7C2B7] truncate">
          {currentNav.label}
        </div>

        {/* Zone 3: Single contextual header action + PWA install */}
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton compact />
          {section !== 'dashboard' ? (
            <button
              type="button"
              onClick={() => handleSelectSection('dashboard')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#2F3D2F] bg-[#131B14] text-xs sm:text-sm font-medium text-[#EDF2ED] hover:bg-[#1E2A1F] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Home className="w-4 h-4 text-[#69C781]" />
              <span>الرئيسية</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={lockSession}
              title="قفل النظام"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#2F3D2F] bg-[#131B14] text-xs sm:text-sm font-medium text-[#EDF2ED] hover:bg-[#1E2A1F] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-4 h-4 text-[#69C781]" />
              <span>قفل</span>
            </button>
          )}
        </div>
      </header>

      <div className="flex-1 flex max-w-[1440px] w-full mx-auto">
        {/* Desktop RTL Sidebar */}
        <aside className="hidden lg:flex lg:w-64 shrink-0 flex-col border-l border-[#232A23] bg-[#131713] p-4">
          <nav className="space-y-1.5" aria-label="التنقل الرئيسي">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = item.id === section;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectSection(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#1E5C34] text-white font-bold'
                      : 'text-[#C8D3C8] hover:bg-[#1A201A] font-medium'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#69C781]'}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-auto pt-4 border-t border-[#232A23] space-y-3">
            {authStatus.licenseInfo && (
              <div className="px-3 py-2 rounded-xl bg-[#171B17] border border-[#252B25] text-[11px] text-[#9BA69B]">
                <div className="truncate text-[#DCE6DC] font-medium">
                  مرخص لـ: {authStatus.licenseInfo.holder}
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={lockSession}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-[#2F3B2F] bg-[#171B17] text-xs font-medium text-[#DCE6DC] hover:bg-[#1D231D] cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-[#69C781]" />
              <span>قفل الجلسة</span>
            </button>
            <div className="text-[11px] text-[#9BA69B] text-center">
              برمجة وتطوير المهندس نجم الدين الشعبي
            </div>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/65"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 w-72 max-w-[85vw] bg-[#131713] h-full border-l border-[#252B25] p-4 flex flex-col">
              <div className="flex items-center justify-between pb-4 border-b border-[#252B25]">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-[#1E5C34] text-white flex items-center justify-center">
                    <Sprout className="w-4 h-4" />
                  </div>
                  <span className="text-sm font-bold text-white">النظام الزراعي</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="إغلاق القائمة"
                  className="p-1.5 rounded-lg text-[#9BA69B] hover:text-white hover:bg-[#1F261F] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <nav className="mt-4 space-y-1.5 flex-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = item.id === section;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectSection(item.id)}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#1E5C34] text-white font-bold'
                          : 'text-[#C8D3C8] hover:bg-[#1A201A] font-medium'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#69C781]'}`} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  lockSession();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-[#2F3B2F] bg-[#171B17] text-xs font-medium text-[#DCE6DC] hover:bg-[#1D231D] cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-[#69C781]" />
                <span>قفل النظام</span>
              </button>
            </aside>
          </div>
        )}

        {/* Active Module Viewport protected by scoped ErrorBoundary */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
          <ErrorBoundary
            key={section}
            scopeLabel={currentNav.label}
            onResetToHome={() => setSection('dashboard')}
          >
            {section === 'dashboard' && <DashboardView onNavigate={handleSelectSection} />}
            {section === 'surveys' && <SurveysView onNotify={notify} />}
            {section === 'farmers' && <FarmersView onNotify={notify} />}
            {section === 'reports' && <ReportsView onNotify={notify} />}
            {section === 'statistics' && <StatisticsView onNotify={notify} />}
            {section === 'backup' && <BackupView onNotify={notify} />}
            {section === 'office' && <OfficeView onNotify={notify} />}
            {section === 'license' && (
              <LicenseSecuritySection
                authStatus={authStatus}
                onChanged={refreshAuth}
                onNotify={notify}
              />
            )}
          </ErrorBoundary>
        </main>
      </div>

      {toast && (
        <div
          key={toast.id}
          role="status"
          className={`fixed bottom-5 left-5 z-50 max-w-sm px-4 py-3 rounded-xl border shadow-lg flex items-center gap-3 text-sm ${
            toast.isError
              ? 'bg-red-950/95 border-red-500/40 text-red-200'
              : 'bg-[#171B17] border-[#2E5E3E] text-[#EDF2ED]'
          }`}
        >
          {toast.isError ? (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#69C781] shrink-0" />
          )}
          <span className="flex-1 leading-snug">{toast.msg}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="إغلاق التنبيه"
            className="text-[#9BA69B] hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthLicenseGate>
        {({ authStatus, lockSession, refreshAuth }) => (
          <AgriWorkspace
            authStatus={authStatus}
            lockSession={lockSession}
            refreshAuth={refreshAuth}
          />
        )}
      </AuthLicenseGate>
      <OfflineIndicator />
    </ErrorBoundary>
  );
}
