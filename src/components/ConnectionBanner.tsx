import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ConnectionBanner: React.FC = () => {
  const { connectionStatus, connectionError, refreshAll } = useApp();

  if (connectionStatus === 'disconnected') {
    return (
      <div
        role="alert"
        className="mb-4 rounded-2xl border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[var(--status-danger-text)] shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-[var(--text-primary)]">Backend Disconnected</p>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {connectionError || 'Unable to reach server.'} Financial actions (upgrades, selling,
              deposits, withdrawals) are disabled until reconnected.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={refreshAll}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry Connection
        </button>
      </div>
    );
  }

  return null;
};
