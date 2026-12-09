import React from 'react';
import { AlertTriangle, RotateCcw, Home, ShieldAlert } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  onResetToHome?: () => void;
  scopeLabel?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorCode: string;
  errorMessage: string;
}

function classifyUiError(error: Error): { code: string; userMessage: string } {
  const raw = `${error.name} ${error.message}`.toLowerCase();
  if (raw.includes('quota') || raw.includes('indexeddb') || raw.includes('idb')) {
    return {
      code: 'UI-STORAGE-ERR',
      userMessage: 'تعذر الوصول إلى مساحة التخزين المحلية في المتصفح. تأكد من توفر مساحة كافية أو عدم استخدام وضع التصفح الخفي المقيد.',
    };
  }
  if (raw.includes('chunk') || raw.includes('dynamically imported module')) {
    return {
      code: 'UI-LOAD-ERR',
      userMessage: 'تعذر تحميل جزء من موارد التطبيق. أعد تحميل الصفحة للمتابعة.',
    };
  }
  return {
    code: 'UI-RENDER-ERR',
    userMessage: 'حدث خطأ غير متوقع أثناء عرض هذه الشاشة. تم عزل الخطأ لحماية بياناتك المحفوظة.',
  };
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorCode: '',
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const info = classifyUiError(error);
    return {
      hasError: true,
      errorCode: info.code,
      errorMessage: info.userMessage,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[ErrorBoundary]', error.name, error.message, info.componentStack?.split('\n')[1]?.trim());
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, errorCode: '', errorMessage: '' });
  };

  private handleGoHome = (): void => {
    this.setState({ hasError: false, errorCode: '', errorMessage: '' });
    if (this.props.onResetToHome) {
      this.props.onResetToHome();
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div dir="rtl" className="min-h-[360px] flex items-center justify-center p-6 bg-[#0E120E]">
        <div className="w-full max-w-lg bg-[#171B17] border border-[#262D26] rounded-2xl p-6 sm:p-8 text-right">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-full bg-red-950/60 border border-red-500/40 flex items-center justify-center shrink-0 text-red-400">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-lg font-bold text-white">
                {this.props.scopeLabel
                  ? `تعذر عرض ${this.props.scopeLabel}`
                  : 'حدث خلل غير متوقع في واجهة النظام'}
              </h2>
              <p className="mt-2 text-sm text-[#B7C2B7] leading-relaxed">
                {this.state.errorMessage}
              </p>
              <div className="mt-3 flex items-center gap-2 text-xs text-[#9BA69B] font-mono-num">
                <ShieldAlert className="w-3.5 h-3.5 text-[#9BA69B] shrink-0" />
                <span>رمز التشخيص الآمن: {this.state.errorCode}</span>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-[#262D26] flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#245B3D] text-white text-sm font-medium hover:bg-[#1E5C34] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>إعادة المحاولة</span>
            </button>

            {this.props.onResetToHome ? (
              <button
                type="button"
                onClick={this.handleGoHome}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-[#EDF2ED] text-sm font-medium hover:bg-[#1B221B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>العودة للرئيسية</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#2F3B2F] bg-[#111511] text-[#EDF2ED] text-sm font-medium hover:bg-[#1B221B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>تحديث الصفحة</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
