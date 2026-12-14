'use client';

import { useToast } from '@/contexts/ToastContext';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

const iconMap = {
  success: <CheckCircle2 className="h-4 w-4 text-[#34D399]" />,
  error: <AlertCircle className="h-4 w-4 text-[#FB7185]" />,
  warning: <AlertTriangle className="h-4 w-4 text-[#FBBF24]" />,
  info: <Info className="h-4 w-4 text-[#8B6CFF]" />,
};

export function ToastContainer() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="flex items-start gap-3 rounded-xl border border-[#2B3142] bg-[#1B2030] p-3.5 shadow-xl"
        >
          <span className="mt-0.5 shrink-0">{iconMap[toast.variant]}</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-[#F5F5FA]">{toast.title}</p>
            {toast.description && (
              <p className="mt-0.5 text-xs text-[#9299AB]">
                {toast.description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="rounded-md p-1 text-[#9299AB] hover:bg-[#22283A] hover:text-[#F5F5FA] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
