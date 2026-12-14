import React from 'react';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { SellingRecord, SellingStatus } from '../types';
import { formatMuskCompact, formatShortDate, formatUsdValue } from '../utils/formatters';

interface SellingHistoryProps {
  records: SellingRecord[];
}

function getSellingStatusMeta(status: SellingStatus): {
  icon: React.ReactNode;
  textClass: string;
} {
  switch (status) {
    case 'Completed':
      return {
        icon: <CheckCircle2 className="w-3.5 h-3.5" />,
        textClass: 'text-[var(--accent-text)]',
      };
    case 'Pending':
      return {
        icon: <Clock className="w-3.5 h-3.5" />,
        textClass: 'text-[var(--text-secondary)]',
      };
    case 'Failed':
      return {
        icon: <XCircle className="w-3.5 h-3.5" />,
        textClass: 'text-[var(--status-danger-text)]',
      };
  }
}

export const SellingHistory: React.FC<SellingHistoryProps> = ({ records }) => {
  return (
    <section
      aria-label="Selling Transaction History"
      className="rounded-3xl border border-[var(--border-primary)] bg-[var(--background-card)] p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-primary)]">
        <h3 className="font-display text-base sm:text-lg font-bold text-[var(--text-primary)]">
          Selling History
        </h3>
        <span className="font-mono-tabular text-xs text-[var(--text-secondary)]">
          {records.length} {records.length === 1 ? 'sale' : 'sales'}
        </span>
      </div>

      {records.length === 0 ? (
        <div className="py-8 text-center">
          <p className="text-sm text-[var(--text-primary)] font-medium">No token sales yet</p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Completed MUSK to USD sales will appear here.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[var(--border-primary)]">
          {records.map((item) => {
            const meta = getSellingStatusMeta(item.status);
            return (
              <li key={item.id} className="py-3.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono-tabular text-sm font-bold text-[var(--text-primary)]">
                      {formatMuskCompact(item.muskSold)} MUSK
                    </span>
                    <span className="text-[var(--text-secondary)]" aria-hidden="true">
                      →
                    </span>
                    <span className="font-mono-tabular text-sm font-semibold text-[var(--accent-text)]">
                      +{formatUsdValue(item.usdCredited)} USD
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                    {item.id} · {formatShortDate(item.createdAt)}
                  </p>
                </div>

                <div
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${meta.textClass}`}
                >
                  {meta.icon}
                  <span>{item.status}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
