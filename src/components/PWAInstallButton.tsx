import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#245B3D] text-white font-semibold hover:bg-[#1E5C34] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-xs sm:text-sm'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>تثبيت التطبيق</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#2F3D2F] bg-[#131B14] text-[#EDF2ED] font-medium hover:bg-[#1E2A1F] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-xs sm:text-sm'
          }`}
        >
          <Smartphone className="w-4 h-4 text-[#69C781] shrink-0" />
          <span>تثبيت على آيفون</span>
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-2xl bg-[#171B17] border border-[#2B342B] p-6 text-right space-y-4">
              <div className="flex items-center justify-between">
                <h3 id="ios-install-title" className="text-base font-bold text-white">
                  تثبيت التطبيق على الهاتف
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="إغلاق"
                  className="p-1.5 rounded-lg text-[#9BA69B] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2.5 text-sm text-[#C8D3C8] leading-relaxed list-decimal list-inside">
                <li>
                  افتح رابط التطبيق في متصفح <strong className="text-white">Safari</strong>.
                </li>
                <li className="flex items-center gap-1.5 flex-wrap">
                  <span>اضغط على زر</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#111511] border border-[#2B342B] text-white text-xs">
                    <Share className="w-3.5 h-3.5 text-[#69C781]" />
                    <span>مشاركة</span>
                  </span>
                  <span>في أسفل المتصفح.</span>
                </li>
                <li>
                  اختر <strong className="text-white">إضافة إلى الشاشة الرئيسية</strong> ثم اضغط <strong className="text-white">إضافة</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full py-2.5 rounded-xl bg-[#245B3D] text-white text-sm font-semibold hover:bg-[#1E5C34] cursor-pointer"
              >
                فهمت
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
