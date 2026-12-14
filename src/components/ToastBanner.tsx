import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ToastBanner: React.FC = () => {
  const { toast, dismissToast } = useApp();

  if (!toast) return null;

  const isError = toast.type === 'error';
  const Icon =
    toast.type === 'success' ? CheckCircle2 : isError ? AlertCircle : Info;

  return (
    <div className="fixed bottom-22 left-4 right-4 z-50 flex justify-center pointer-events-none">
      <div
        role="status"
        className={`pointer-events-auto max-w-md w-full rounded-2xl border px-4 py-3 backdrop-blur-md shadow-xl flex items-center justify-between gap-3 ${
          isError
            ? 'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--text-primary)]'
            : 'border-[var(--accent-primary)] bg-[var(--background-card)]/95 text-[var(--text-primary)]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Icon
            className={`w-4 h-4 shrink-0 ${
              isError ? 'text-[var(--status-danger-text)]' : 'text-[var(--accent-text)]'
            }`}
          />
          <p className="text-xs font-medium leading-snug">{toast.message}</p>
        </div>
        <button
          type="button"
          onClick={dismissToast}
          aria-label="Dismiss message"
          className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
