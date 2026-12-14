import React from 'react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  SearchCheck,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { WithdrawalRecord, WithdrawalStatus } from '../types';
import { formatShortDate, truncateAddress } from '../utils/formatters';

interface TransactionHistoryProps {
  records: WithdrawalRecord[];
}

function getStatusMeta(status: WithdrawalStatus): {
  icon: React.ReactNode;
  textClass: string;
} {
  switch (status) {
    case 'Pending':
      return {
        icon: <Clock className="w-3.5 h-3.5" />,
        textClass: 'text-[var(--text-secondary)]',
      };
    case 'Under Review':
      return {
        icon: <SearchCheck className="w-3.5 h-3.5" />,
        textClass: 'text-[var(--accent-text)]',
      };
    case 'Approved':
      return {
        icon: <ShieldCheck className="w-3.5 h-3.5" />,
        textClass: 'text-[var(--accent-text)]',
      };
    case 'Processing':
      return {
        icon: <Loader2 className="w-3.5 h-3.5 animate-spin" />,
        textClass: 'text-[var(--accent-text)]',
      };
    case 'Completed':
      return {
        icon: <CheckCircle2 className="w-3.5 h-3.5" />,
        textClass: 'text-[var(--text-primary)]',
      };
    case 'Rejected':
      return {
        icon: <XCircle className="w-3.5 h-3.5" />,
        textClass: 'text-[var(--status-danger-text)]',
      };
  }
}

export const TransactionHistory: React.FC<TransactionHistoryProps> = ({ records }) => {
  return (
    <section
      aria-label="Withdrawal History"
      className="rounded-3xl border border-[var(--border-primary)] bg-[var(--background-card)] p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-primary)]">
        <h3 className="font-display text-base sm:text-lg font-bold text-[var(--text-primary)]">
          Withdrawal History
        </h3>
        <span className="font-mono-tabular text-xs text-[var(--text-secondary)]">
          {records.length} {records.length === 1 ? 'request' : 'requests'}
        </span>
      </div>

      {records.length === 0 ? (
        <div className="py-8 text-center">
          <p className="text-sm text-[var(--text-primary)] font-medium">
            No withdrawal requests yet
          </p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Submitted requests will appear here with live backend review status.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[var(--border-primary)]">
          {records.map((item) => {
            const meta = getStatusMeta(item.status);
            return (
              <li key={item.id} className="py-3.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono-tabular text-sm font-bold text-[var(--text-primary)]">
                      {item.amountUsdt.toFixed(2)} USDT
                    </span>
                    <span className="text-[var(--text-secondary)]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs text-[var(--text-secondary)]">{item.network}</span>
                  </div>
                  <p className="mt-1 text-xs font-mono-tabular text-[var(--text-secondary)] truncate">
                    To: {truncateAddress(item.destinationAddress)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    {item.id} · {formatShortDate(item.createdAt)}
                    {item.note ? ` · ${item.note}` : ''}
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
