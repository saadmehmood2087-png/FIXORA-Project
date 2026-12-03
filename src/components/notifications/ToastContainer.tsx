import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { ToastMessage } from '../../types';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed top-20 right-4 sm:right-6 z-50 flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => {
        const isSuccess = toast.variant === 'success';
        const isError = toast.variant === 'error';

        const containerClasses = isSuccess
          ? 'bg-white border-emerald-200 text-[#0A1628]'
          : isError
          ? 'bg-white border-red-200 text-[#0A1628]'
          : 'bg-white border-teal-200 text-[#0A1628]';

        const accentBarClasses = isSuccess
          ? 'bg-[#0D9488]'
          : isError
          ? 'bg-red-600'
          : 'bg-[#0A1628]';

        return (
          <div
            key={toast.id}
            role={isError ? 'alert' : 'status'}
            className={`pointer-events-auto relative overflow-hidden rounded-xl border shadow-lg pl-4 pr-3 py-3.5 flex items-start gap-3 transition-all ${containerClasses}`}
          >
            <span
              aria-hidden="true"
              className={`absolute left-0 top-0 bottom-0 w-1 ${accentBarClasses}`}
            />

            {isSuccess ? (
              <CheckCircle2 className="w-5 h-5 text-[#0D9488] shrink-0 mt-0.5" />
            ) : isError ? (
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-5 h-5 text-[#0A1628] shrink-0 mt-0.5" />
            )}

            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-[#0A1628] leading-snug">{toast.title}</p>
              {toast.message && (
                <p className="mt-0.5 text-xs text-slate-600 leading-relaxed break-words">
                  {toast.message}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="p-1 rounded-md text-slate-400 hover:text-[#0A1628] hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
