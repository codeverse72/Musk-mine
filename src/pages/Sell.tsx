import React from 'react';
import { ArrowRight } from 'lucide-react';
import { SellingHistory } from '../components/SellingHistory';
import { TokenSellingCard } from '../components/TokenSellingCard';
import { useApp } from '../context/AppContext';
import { formatUsdValue } from '../utils/formatters';

export const Sell: React.FC = () => {
  const { setActiveTab, withdrawalEligibility, sellingHistory, usdBalance } = useApp();

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7">
          <TokenSellingCard />
        </div>

        <div className="lg:col-span-5 space-y-5">
          <aside className="rounded-3xl border border-[var(--border-primary)] bg-[var(--background-card)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-primary)]">
              <span className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">
                Available Balance
              </span>
              <span className="font-mono-tabular text-base font-bold text-[var(--accent-text)]">
                {formatUsdValue(usdBalance)} USD
              </span>
            </div>

            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              How Token Selling Works
            </h3>
            <ol className="space-y-3 text-xs text-[var(--text-secondary)] leading-relaxed">
              <li className="flex gap-2.5">
                <span className="font-mono-tabular font-bold text-[var(--accent-text)] shrink-0">
                  01.
                </span>
                <span>
                  Mine MUSK tokens passively with your active spacecraft.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="font-mono-tabular font-bold text-[var(--accent-text)] shrink-0">
                  02.
                </span>
                <span>
                  Review theoretical value against active reward reserve coverage, then convert
                  MUSK at the backend rate (100 MUSK = $0.01 USD) into your USD wallet balance.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="font-mono-tabular font-bold text-[var(--accent-text)] shrink-0">
                  03.
                </span>
                <span>
                  Complete the one-time $2 USDT withdrawal verification (credited back to your USD
                  balance) in Withdraw to enable payouts.
                </span>
              </li>
            </ol>

            <div className="pt-2 border-t border-[var(--border-primary)]">
              <button
                type="button"
                onClick={() => setActiveTab('withdraw')}
                className="w-full min-h-[44px] px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--background-primary)] hover:border-[var(--accent-primary)] text-xs font-semibold text-[var(--text-primary)] flex items-center justify-between transition-colors"
              >
                <span>
                  {withdrawalEligibility?.isUnlocked
                    ? 'Go to Unlocked Withdrawals'
                    : 'Verify & Unlock Withdrawals'}
                </span>
                <ArrowRight className="w-4 h-4 text-[var(--accent-text)]" />
              </button>
            </div>
          </aside>
        </div>
      </div>

      <SellingHistory records={sellingHistory} />
    </div>
  );
};
