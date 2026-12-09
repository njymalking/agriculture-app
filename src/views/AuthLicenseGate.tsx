import React, { useCallback, useEffect, useState } from 'react';
import {
  Copy,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Sprout,
} from 'lucide-react';
import {
  type AuthGateStatus,
  activateLicenseToken,
  clearLicenseToken,
  getAuthGateStatus,
  setupPasscode,
  verifyPasscode,
} from '../services/licenseAuth';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface AuthLicenseGateProps {
  children: (ctx: {
    authStatus: AuthGateStatus;
    lockSession: () => void;
    refreshAuth: () => Promise<void>;
  }) => React.ReactNode;
}

export function AuthLicenseGate({ children }: AuthLicenseGateProps) {
  const [status, setStatus] = useState<AuthGateStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setBootError(null);
    try {
      const s = await getAuthGateStatus();
      setStatus(s);
    } catch {
      setBootError('تعذر فحص حالة الترخيص والمصادقة المحلية.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  if (loading || !status) {
    return (
      <div dir="rtl" className="min-h-screen bg-[#0E120E] text-[#EDF2ED] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-[#171B17] border border-[#262D26] rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-[#1E5C34] text-white flex items-center justify-center mx-auto">
            <Sprout className="w-6 h-6" />
          </div>
          {bootError ? (
            <>
              <p className="text-sm text-red-400">{bootError}</p>
              <button
                type="button"
                onClick={() => void loadStatus()}
                className="px-5 py-2.5 rounded-xl bg-[#245B3D] text-white text-sm font-semibold hover:bg-[#1E5C34] cursor-pointer"
              >
                إعادة المحاولة
              </button>
            </>
          ) : (
            <p className="text-sm text-[#9BA69B]">جاري التحقق من الترخيص وأمان النظام...</p>
          )}
        </div>
      </div>
    );
  }

  if (!status.licenseValid) {
    return (
      <LicenseActivationScreen
        status={status}
        onActivated={async () => {
          await loadStatus();
        }}
      />
    );
  }

  if (!unlocked) {
    return (
      <PasscodeUnlockScreen
        status={status}
        onUnlocked={async () => {
          await loadStatus();
          setUnlocked(true);
        }}
      />
    );
  }

  return (
    <>
      {children({
        authStatus: status,
        lockSession: () => setUnlocked(false),
        refreshAuth: loadStatus,
      })}
    </>
  );
}

function LicenseActivationScreen({
  status,
  onActivated,
}: {
  status: AuthGateStatus;
  onActivated: () => Promise<void>;
}) {
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const copyDevice = async () => {
    try {
      await navigator.clipboard.writeText(status.deviceCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError('تعذر نسخ رمز الجهاز تلقائيًا، حدده وانسخه يدويًا.');
    }
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) {
      setError('أدخل رمز الترخيص (AGRI1...) أولًا.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await activateLicenseToken(token);
      setToken('');
      await onActivated();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'الترخيص غير صالح لهذا الجهاز أو انتهت صلاحيته.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#0E120E] text-[#EDF2ED] flex flex-col justify-center p-4 sm:p-6">
      <div className="w-full max-w-xl mx-auto space-y-5">
        <div className="bg-[#171B17] border border-[#262D26] rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-col items-center text-center gap-3">
            <div className="w-14 h-14 rounded-full bg-[#1E5C34] text-white flex items-center justify-center">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">تفعيل النظام الزراعي</h1>
              <p className="mt-1.5 text-xs sm:text-sm text-[#9BA69B] leading-relaxed">
                أرسل رمز الجهاز إلى مالك التطبيق (المهندس نجم الدين الشعبي) للحصول على رمز ترخيص خاص بهذا الجهاز. التحقق من التوقيع الرقمي يتم محليًا دون إنترنت.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#111511] border border-[#262D26] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#9BA69B]">رمز الجهاز الخاص بك</span>
              <button
                type="button"
                onClick={() => void copyDevice()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2F3B2F] bg-[#171B17] text-xs font-medium text-[#EDF2ED] hover:bg-[#1E241E] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#58B970]" />
                <span>{copied ? 'تم النسخ' : 'نسخ رمز الجهاز'}</span>
              </button>
            </div>
            <div
              dir="ltr"
              className="text-xs font-mono-num text-[#DCE6DC] break-all select-all bg-[#0B0E0B] p-2.5 rounded-lg border border-[#222922]"
            >
              {status.deviceCode}
            </div>
          </div>

          <form onSubmit={(e) => void handleActivate(e)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#C8D3C8] mb-1.5">
                رمز الترخيص (AGRI1...)
              </label>
              <textarea
                rows={4}
                dir="ltr"
                maxLength={8192}
                value={token}
                disabled={busy || !status.publicKeyConfigured}
                onChange={(e) => {
                  setToken(e.target.value);
                  setError(null);
                }}
                placeholder="AGRI1.eyJ2IjoxLCJhcHAiOi..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#111511] border border-[#2B342B] text-xs font-mono-num text-[#EDF2ED] placeholder-[#6B766B] focus:outline-none focus:border-[#4B9B64] disabled:opacity-50"
              />
            </div>

            {error && (
              <div className="p-3 rounded-xl border border-red-500/40 bg-red-950/40 text-xs text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy || !status.publicKeyConfigured}
              className="w-full py-3 rounded-xl bg-[#245B3D] text-white text-sm font-bold hover:bg-[#1E5C34] disabled:opacity-45 transition-colors cursor-pointer"
            >
              {busy ? 'جاري التحقق والتفعيل...' : 'تفعيل التطبيق'}
            </button>
          </form>

          <div className="flex justify-center">
            <PWAInstallButton />
          </div>
        </div>

        <div className="bg-[#171B17] border border-[#262D26] rounded-xl py-3 text-center text-xs text-[#9BA69B]">
          برمجة وتطوير المهندس نجم الدين الشعبي
        </div>
      </div>
    </div>
  );
}

function PasscodeUnlockScreen({
  status,
  onUnlocked,
}: {
  status: AuthGateStatus;
  onUnlocked: () => Promise<void>;
}) {
  const [pass, setPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [obscure, setObscure] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSetup = !status.hasPasscode;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pass.length < 12 || pass.length > 128) {
      setError('طول عبارة المرور يجب أن يكون من 12 إلى 128 حرفًا.');
      return;
    }
    if (isSetup && pass !== confirm) {
      setError('عبارة المرور وتأكيدها غير متطابقتين.');
      return;
    }

    setBusy(true);
    try {
      if (isSetup) {
        await setupPasscode(pass);
      } else {
        const ok = await verifyPasscode(pass);
        if (!ok) {
          setError('عبارة المرور غير صحيحة. تحقق منها وحاول مجددًا.');
          return;
        }
      }
      setPass('');
      setConfirm('');
      await onUnlocked();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر التحقق من المصادقة.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#0E120E] text-[#EDF2ED] flex flex-col justify-center p-4 sm:p-6">
      <div className="w-full max-w-md mx-auto space-y-5">
        <div className="bg-[#171B17] border border-[#262D26] rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-col items-center text-center gap-3">
            <div className="w-14 h-14 rounded-full bg-[#1E5C34] text-white flex items-center justify-center">
              <Lock className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">
                {isSetup ? 'حماية النظام الزراعي' : 'فتح النظام الزراعي'}
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-[#9BA69B] leading-relaxed">
                {isSetup
                  ? 'أنشئ عبارة مرور خاصة لحماية الدخول إلى البيانات. لا توجد آلية لاستعادة العبارة عند نسيانها.'
                  : 'أدخل عبارة المرور لفتح النظام والوصول إلى السجلات.'}
              </p>
            </div>
          </div>

          {status.licenseInfo && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#111511] border border-[#262D26] flex items-center justify-between gap-2 text-xs">
              <span className="text-[#9BA69B]">مرخص لـ:</span>
              <span className="font-semibold text-[#69C781] truncate">{status.licenseInfo.holder}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#C8D3C8] mb-1.5">
                عبارة المرور (12–128 حرفًا)
              </label>
              <div className="relative">
                <input
                  type={obscure ? 'password' : 'text'}
                  value={pass}
                  onChange={(e) => setPass(e.target.value)}
                  minLength={12}
                  maxLength={128}
                  required
                  dir="ltr"
                  placeholder="••••••••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#111511] border border-[#2B342B] text-sm text-[#EDF2ED] placeholder-[#6B766B] focus:outline-none focus:border-[#4B9B64]"
                />
                <button
                  type="button"
                  onClick={() => setObscure((v) => !v)}
                  aria-label={obscure ? 'إظهار عبارة المرور' : 'إخفاء عبارة المرور'}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9BA69B] hover:text-white cursor-pointer"
                >
                  {obscure ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {isSetup && (
              <div>
                <label className="block text-xs font-semibold text-[#C8D3C8] mb-1.5">
                  تأكيد عبارة المرور
                </label>
                <input
                  type={obscure ? 'password' : 'text'}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  minLength={12}
                  maxLength={128}
                  required
                  dir="ltr"
                  placeholder="••••••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#111511] border border-[#2B342B] text-sm text-[#EDF2ED] placeholder-[#6B766B] focus:outline-none focus:border-[#4B9B64]"
                />
              </div>
            )}

            {error && (
              <div className="p-3 rounded-xl border border-red-500/40 bg-red-950/40 text-xs text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl bg-[#245B3D] text-white text-sm font-bold hover:bg-[#1E5C34] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {busy ? 'جاري التحقق...' : isSetup ? 'حفظ عبارة المرور وفتح النظام' : 'فتح النظام'}
            </button>
          </form>

          <div className="flex justify-center">
            <PWAInstallButton />
          </div>
        </div>

        <div className="bg-[#171B17] border border-[#262D26] rounded-xl py-3 text-center text-xs text-[#9BA69B]">
          برمجة وتطوير المهندس نجم الدين الشعبي
        </div>
      </div>
    </div>
  );
}

export function LicenseSecuritySection({
  authStatus,
  onChanged,
  onNotify,
}: {
  authStatus: AuthGateStatus;
  onChanged: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [savingPass, setSavingPass] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [copiedDevice, setCopiedDevice] = useState(false);

  const handleCopyDevice = async () => {
    try {
      await navigator.clipboard.writeText(authStatus.deviceCode);
      setCopiedDevice(true);
      setTimeout(() => setCopiedDevice(false), 2000);
    } catch {
      onNotify('تعذر نسخ رمز الجهاز.', true);
    }
  };

  const handleChangePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPass.length < 12 || newPass.length > 128 || newPass !== confirmPass) {
      onNotify('تحقق من طول عبارة المرور (12–128) وتطابقها.', true);
      return;
    }
    setSavingPass(true);
    try {
      await setupPasscode(newPass);
      setNewPass('');
      setConfirmPass('');
      await onChanged();
      onNotify('تم تحديث عبارة مرور الدخول بنجاح.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر تحديث عبارة المرور.', true);
    } finally {
      setSavingPass(false);
    }
  };

  const handleClearLicense = async () => {
    setConfirmClearOpen(false);
    await clearLicenseToken();
    await onChanged();
  };

  return (
    <div className="space-y-6">
      <section className="bg-[#171B17] border border-[#262D26] rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#1E5C34] text-white flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">حالة الترخيص والمصادقة</h2>
              <p className="text-xs text-[#9BA69B]">الترخيص الموقّع رقميًا من المالك والمرتبط بهذا الجهاز</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="px-3.5 py-2 rounded-xl border border-red-500/40 bg-red-950/30 text-xs font-medium text-red-300 hover:bg-red-950/50 cursor-pointer"
          >
            إلغاء تفعيل الترخيص الحالي
          </button>
        </div>

        {authStatus.licenseInfo && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-[#111511] border border-[#262D26]">
              <div className="text-[#9BA69B]">المرخص له</div>
              <div className="mt-1 font-bold text-white">{authStatus.licenseInfo.holder}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#111511] border border-[#262D26]">
              <div className="text-[#9BA69B]">الصلاحية</div>
              <div className="mt-1 font-bold text-[#69C781]">
                {authStatus.licenseInfo.expires ? authStatus.licenseInfo.expires.slice(0, 10) : 'ترخيص دائم'}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#111511] border border-[#262D26]">
              <div className="text-[#9BA69B]">معرف الترخيص</div>
              <div className="mt-1 font-mono-num text-[#DCE6DC] truncate" dir="ltr">
                {authStatus.licenseInfo.id}
              </div>
            </div>
          </div>
        )}

        <div className="p-3.5 rounded-xl bg-[#111511] border border-[#262D26] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#9BA69B]">رمز الجهاز</span>
            <button
              type="button"
              onClick={() => void handleCopyDevice()}
              className="inline-flex items-center gap-1 text-xs text-[#69C781] hover:underline cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copiedDevice ? 'تم النسخ' : 'نسخ'}</span>
            </button>
          </div>
          <div className="text-xs font-mono-num text-[#DCE6DC] break-all select-all" dir="ltr">
            {authStatus.deviceCode}
          </div>
        </div>
      </section>

      <section className="bg-[#171B17] border border-[#262D26] rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-bold text-white">تغيير عبارة مرور الدخول</h2>
        <form onSubmit={(e) => void handleChangePasscode(e)} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="relative">
            <input
              type={showPass ? 'text' : 'password'}
              dir="ltr"
              minLength={12}
              maxLength={128}
              required
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="عبارة المرور الجديدة (12–128 حرفًا)"
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#111511] border border-[#2B342B] text-sm text-[#EDF2ED]"
            />
            <button
              type="button"
              onClick={() => setShowPass((v) => !v)}
              aria-label="إظهار/إخفاء"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9BA69B] cursor-pointer"
            >
              {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <input
            type={showPass ? 'text' : 'password'}
            dir="ltr"
            minLength={12}
            maxLength={128}
            required
            value={confirmPass}
            onChange={(e) => setConfirmPass(e.target.value)}
            placeholder="تأكيد عبارة المرور الجديدة"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#111511] border border-[#2B342B] text-sm text-[#EDF2ED]"
          />

          <div className="md:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={savingPass}
              className="px-5 py-2.5 rounded-xl bg-[#245B3D] text-white text-sm font-semibold hover:bg-[#1E5C34] disabled:opacity-50 cursor-pointer"
            >
              {savingPass ? 'جاري التحديث...' : 'تحديث عبارة المرور'}
            </button>
          </div>
        </form>
      </section>

      <ConfirmDialog
        open={confirmClearOpen}
        danger
        title="إلغاء تفعيل الترخيص"
        body="سيؤدي إلغاء التفعيل إلى إقفال التطبيق وطلب رمز ترخيص جديد موقّع من المالك لإعادة فتحه على هذا الجهاز."
        confirmLabel="إلغاء التفعيل"
        onConfirm={() => void handleClearLicense()}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
}
