import React from 'react';
import { CheckCircle2, Clock, RotateCcw, XCircle } from 'lucide-react';
import { RocketPurchaseRecord, RocketPurchaseStatus } from '../types';
import { formatShortDate, truncateAddress } from '../utils/formatters';

interface RocketPurchaseHistoryProps {
  records: RocketPurchaseRecord[];
}

function getPurchaseStatusMeta(status: RocketPurchaseStatus): {
  icon: React.ReactNode;
  textClass: string;
} {
  switch (status) {
    case 'Confirmed':
      return {
        icon: <CheckCircle2 className="w-3.5 h-3.5" />,
        textClass: 'text-[var(--accent-text)]',
      };
    case 'Pending':
      return {
        icon: <Clock className="w-3.5 h-3.5" />,
        textClass: 'text-[var(--text-secondary)]',
      };
    case 'Refunded':
      return {
        icon: <RotateCcw className="w-3.5 h-3.5" />,
        textClass: 'text-[var(--text-primary)]',
      };
    case 'Failed':
      return {
        icon: <XCircle className="w-3.5 h-3.5" />,
        textClass: 'text-[var(--status-danger-text)]',
      };
  }
}

export const RocketPurchaseHistory: React.FC<RocketPurchaseHistoryProps> = ({ records }) => {
  return (
    <section
      aria-label="Rocket Purchase Ledger"
      className="rounded-3xl border border-[var(--border-primary)] bg-[var(--background-card)] p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-primary)]">
        <h3 className="font-display text-base sm:text-lg font-bold text-[var(--text-primary)]">
          Rocket Purchase History
        </h3>
        <span className="font-mono-tabular text-xs text-[var(--text-secondary)]">
          {records.length} {records.length === 1 ? 'order' : 'orders'}
        </span>
      </div>

      {records.length === 0 ? (
        <div className="py-7 text-center">
          <p className="text-sm text-[var(--text-primary)] font-medium">
            No rocket purchases recorded yet
          </p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Verified USDT and USD wallet rocket purchases appear in this auditable ledger.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[var(--border-primary)]">
          {records.map((item) => {
            const meta = getPurchaseStatusMeta(item.status);
            return (
              <li key={item.id} className="py-3.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-display text-sm font-bold text-[var(--text-primary)]">
                      {item.rocketName}
                    </span>
                    <span className="text-[var(--text-secondary)]" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono-tabular text-sm font-semibold text-[var(--accent-text)]">
                      ${item.amountUsd.toFixed(2)} {item.currency}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-mono-tabular text-[var(--text-secondary)] truncate">
                    {item.id} ·{' '}
                    {item.paymentMethod === 'usd_wallet'
                      ? 'USD Wallet'
                      : item.networkLabel || 'USDT'}
                    {item.txHash ? ` · Tx: ${truncateAddress(item.txHash)}` : ''}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    {formatShortDate(item.createdAt)}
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
