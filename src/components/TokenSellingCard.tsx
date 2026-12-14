import React, { useState } from 'react';
import { AlertCircle, ArrowLeftRight, CheckCircle2, Info, ShieldCheck, X } from 'lucide-react';
import {
  MIN_SELL_MUSK,
  QUICK_SELL_AMOUNTS,
  SELL_RATE_MUSK_UNIT,
  SELL_RATE_USD_UNIT,
} from '../config/constants';
import { useApp } from '../context/AppContext';
import { useTelegram } from '../hooks/useTelegram';
import { calculateSellUsdEstimate } from '../utils/calculations';
import { formatMuskCompact, formatUsdValue } from '../utils/formatters';

export const TokenSellingCard: React.FC = () => {
  const {
    liveSnapshot,
    selling,
    usdBalance,
    confirmTokenSale,
    isActionDisabled,
    isSubmitting,
    connectionStatus,
    settings,
  } = useApp();
  const { haptic } = useTelegram(settings.hapticsEnabled);

  const [amountInput, setAmountInput] = useState<string>('100');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const rateMusk = selling?.rateMuskPerUnit ?? SELL_RATE_MUSK_UNIT;
  const rateUsd = selling?.rateUsdPerUnit ?? SELL_RATE_USD_UNIT;
  const minSell = selling?.minSellMusk ?? MIN_SELL_MUSK;
  const availableMusk = liveSnapshot.availableBalanceMusk;

  const isBackendLoaded = Boolean(selling);
  const reserveSupported = selling ? selling.reserveSupported && selling.sellingEnabled : false;
  const rewardReserveUsd = selling?.rewardReserveUsd ?? 0;
  const projectedDailyEmissionUsd = selling?.projectedDailyEmissionUsd ?? 0;

  const theoreticalTotalUsd = calculateSellUsdEstimate(availableMusk, rateMusk, rateUsd);
  const actualRedeemableUsd = reserveSupported
    ? Math.min(theoreticalTotalUsd, selling?.maxRedeemableUsd ?? rewardReserveUsd)
    : 0;

  const parsedAmount = Number(amountInput);
  const isValidNumber = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const estimatedUsd = isValidNumber
    ? calculateSellUsdEstimate(parsedAmount, rateMusk, rateUsd)
    : 0;

  const belowMinimum = isValidNumber && parsedAmount < minSell;
  const exceedsBalance = isValidNumber && parsedAmount > availableMusk;
  const exceedsReserve = isValidNumber && reserveSupported && estimatedUsd > rewardReserveUsd;
  const canProceed =
    !isActionDisabled &&
    isBackendLoaded &&
    reserveSupported &&
    isValidNumber &&
    !belowMinimum &&
    !exceedsBalance &&
    !exceedsReserve;

  const handleQuickSelect = (value: number | 'MAX') => {
    haptic('selection');
    if (value === 'MAX') {
      const floored = Math.floor(availableMusk * 100) / 100;
      setAmountInput(floored > 0 ? String(floored) : '0');
    } else {
      setAmountInput(String(value));
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (raw === '' || /^\d*\.?\d{0,4}$/.test(raw)) {
      setAmountInput(raw);
    }
  };

  const handleSubmitSale = async () => {
    if (!canProceed) return;
    const ok = await confirmTokenSale(parsedAmount);
    if (ok) {
      setConfirmOpen(false);
    }
  };

  return (
    <>
      <section
        aria-label="Sell MUSK Tokens"
        className="rounded-3xl border border-[var(--border-primary)] bg-[var(--background-card)] p-5 sm:p-6"
      >
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-[var(--border-primary)]">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-wide text-[var(--text-primary)]">
              SELL YOUR MUSK
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Backend-verified conversion of mined MUSK into your USD wallet balance
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
              Policy Rate
            </p>
            <p className="font-mono-tabular text-xs sm:text-sm font-semibold text-[var(--accent-text)] mt-0.5">
              {rateMusk.toLocaleString('en-US')} MUSK = ${rateUsd.toFixed(2)} USD
            </p>
          </div>
        </div>

        {/* Distinct Balances: MUSK, Theoretical Policy Value vs Actual Available Redemption & USD Wallet */}
        <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl border border-[var(--border-primary)] bg-[var(--background-primary)] p-4">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
              Available MUSK
            </p>
            <p className="mt-1 font-mono-tabular text-base sm:text-lg font-bold text-[var(--text-primary)]">
              {formatMuskCompact(availableMusk)}
            </p>
            <p className="mt-0.5 text-[10px] font-mono-tabular text-[var(--text-secondary)]">
              Theoretical Value: {formatUsdValue(theoreticalTotalUsd)}
            </p>
          </div>
          <div className="border-l border-[var(--border-primary)] pl-3 sm:pl-4">
            <p className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
              Actual Redeemable / Wallet
            </p>
            <p className="mt-1 font-mono-tabular text-base sm:text-lg font-bold text-[var(--accent-text)]">
              {formatUsdValue(actualRedeemableUsd)}{' '}
              <span className="text-xs font-normal text-[var(--text-secondary)]">max</span>
            </p>
            <p className="mt-0.5 text-[10px] font-mono-tabular text-[var(--text-secondary)]">
              USD Wallet: {formatUsdValue(usdBalance)}
            </p>
          </div>
        </div>

        {/* Reward Reserve Verification Banner */}
        <div
          className={`mt-3 rounded-2xl border p-3.5 text-xs ${
            reserveSupported
              ? 'border-[var(--border-primary)] bg-[var(--background-primary)]'
              : 'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[var(--text-primary)]">
              Backend Reward Reserve Check
            </span>
            <span
              className={`font-mono-tabular font-semibold ${
                reserveSupported
                  ? 'text-[var(--accent-text)]'
                  : 'text-[var(--status-danger-text)]'
              }`}
            >
              {reserveSupported ? 'RESERVE VERIFIED' : 'SELLING PAUSED'}
            </span>
          </div>
          <p
            className={`mt-1 text-[11px] ${
              reserveSupported
                ? 'text-[var(--text-secondary)]'
                : 'text-[var(--status-danger-text)]'
            }`}
          >
            {selling?.reserveStatusMessage ??
              'Verifying reward reserve capacity against projected emissions...'}
          </p>
          {selling && (
            <div className="mt-2 pt-2 border-t border-[var(--border-primary)] flex items-center justify-between text-[11px] font-mono-tabular text-[var(--text-secondary)]">
              <span>Reserve Pool: {formatUsdValue(rewardReserveUsd)}</span>
              <span>24h Projected Emissions: {formatUsdValue(projectedDailyEmissionUsd)}/day</span>
            </div>
          )}
        </div>

        {/* Quantity Input */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-xs mb-2">
            <label htmlFor="sell-musk-input" className="font-medium text-[var(--text-primary)]">
              Token Quantity (MUSK)
            </label>
            <span className="text-[var(--text-secondary)] font-mono-tabular">
              Min: {minSell} MUSK
            </span>
          </div>

          <div className="relative">
            <input
              id="sell-musk-input"
              type="text"
              inputMode="decimal"
              value={amountInput}
              onChange={handleInputChange}
              placeholder="0.00"
              className="w-full h-13 pl-4 pr-20 rounded-xl border border-[var(--border-strong)] bg-[var(--background-input)] text-[var(--text-primary)] font-mono-tabular text-lg font-semibold focus:outline-none focus:border-[var(--accent-primary)] transition-colors"
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-display font-bold tracking-wider text-[var(--accent-text)]">
              MUSK
            </span>
          </div>

          {/* Quick Selection Buttons */}
          <div className="mt-2.5 grid grid-cols-4 gap-2">
            {QUICK_SELL_AMOUNTS.map((preset) => {
              const isSelected = Number(amountInput) === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleQuickSelect(preset)}
                  className={`min-h-[44px] rounded-xl text-xs font-mono-tabular font-semibold border transition-all active:scale-[0.97] ${
                    isSelected
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--text-primary)]'
                      : 'border-[var(--border-primary)] bg-[var(--background-primary)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {preset.toLocaleString('en-US')}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => handleQuickSelect('MAX')}
              className="min-h-[44px] rounded-xl text-xs font-mono-tabular font-semibold border border-[var(--border-primary)] bg-[var(--background-primary)] hover:border-[var(--accent-primary)] text-[var(--text-primary)] transition-all active:scale-[0.97]"
            >
              MAX
            </button>
          </div>
        </div>

        {/* Instant Estimated USD Value */}
        <div className="mt-5 rounded-2xl border border-[var(--border-primary)] bg-[var(--background-primary)] p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[var(--text-primary)] font-medium">
              Estimated Redemption Value
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
              Subject to backend validation &amp; active reward reserve
            </p>
          </div>
          <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-[var(--accent-text)]">
            {formatUsdValue(estimatedUsd)}
          </p>
        </div>

        {/* Validation Notices */}
        {exceedsBalance && (
          <div className="mt-3 flex items-center gap-2 text-xs text-[var(--status-danger-text)]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Amount exceeds your available MUSK balance.</span>
          </div>
        )}
        {exceedsReserve && !exceedsBalance && (
          <div className="mt-3 flex items-center gap-2 text-xs text-[var(--status-danger-text)]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Requested redemption exceeds available backend reward reserve.</span>
          </div>
        )}
        {belowMinimum && !exceedsBalance && (
          <div className="mt-3 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <AlertCircle className="w-4 h-4 shrink-0 text-[var(--text-primary)]" />
            <span>Minimum token sale is {minSell} MUSK.</span>
          </div>
        )}

        {/* Atomic Backend Notice */}
        <div className="mt-4 rounded-xl border border-[var(--border-primary)] bg-[var(--background-primary)] p-3 flex items-start gap-2.5 text-[11px] text-[var(--text-secondary)] leading-relaxed">
          <Info className="w-4 h-4 text-[var(--text-secondary)] shrink-0 mt-0.5" />
          <span>
            Theoretical token value reflects the configured rate; virtual power increases in-game
            mining speed only and does not guarantee cash returns. Actual redemption settles
            atomically on the backend when verified reward reserves support emissions.
          </span>
        </div>

        {/* SELL TOKENS CTA */}
        <button
          type="button"
          disabled={!canProceed}
          onClick={() => {
            haptic('light');
            setConfirmOpen(true);
          }}
          className="mt-4 w-full min-h-[48px] px-5 py-3 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-[var(--text-primary)] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.98] transition-all"
        >
          <ArrowLeftRight className="w-4 h-4" />
          <span>
            {connectionStatus !== 'connected'
              ? 'Backend Disconnected'
              : !reserveSupported
                ? 'Reserve Verification Required'
                : 'SELL TOKENS'}
          </span>
        </button>
      </section>

      {/* Sale Confirmation Modal */}
      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-sell-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--background-primary)]/80 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => !isSubmitting && setConfirmOpen(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[var(--border-strong)] bg-[var(--background-card)] p-5 sm:p-6 pb-safe shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-[var(--border-strong)] mx-auto mb-4 sm:hidden" />

            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[var(--accent-text)]">Review Token Sale</p>
                <h3
                  id="confirm-sell-title"
                  className="font-display text-xl font-bold text-[var(--text-primary)] mt-0.5"
                >
                  Confirm MUSK Sale
                </h3>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setConfirmOpen(false)}
                aria-label="Close confirmation"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--background-elevated)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 rounded-2xl border border-[var(--border-primary)] bg-[var(--background-primary)] p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">MUSK to Sell</span>
                <span className="font-mono-tabular font-bold text-[var(--text-primary)] text-sm">
                  {formatMuskCompact(parsedAmount)} MUSK
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">Backend Policy Rate</span>
                <span className="font-mono-tabular text-[var(--text-secondary)]">
                  {rateMusk} MUSK = ${rateUsd.toFixed(2)} USD
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[var(--border-primary)]">
                <span className="text-[var(--text-secondary)]">Authoritative USD Credit</span>
                <span className="font-mono-tabular font-bold text-[var(--accent-text)] text-base">
                  +{formatUsdValue(estimatedUsd)} USD
                </span>
              </div>
            </div>

            <div className="mt-3 flex items-start gap-2 text-[11px] text-[var(--text-secondary)]">
              <ShieldCheck className="w-4 h-4 text-[var(--accent-text)] shrink-0 mt-0.5" />
              <span>
                The backend verifies token ownership and reward reserve liquidity before deducting
                MUSK and crediting your USD wallet atomically.
              </span>
            </div>

            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setConfirmOpen(false)}
                className="min-h-[48px] px-4 rounded-xl border border-[var(--border-primary)] bg-[var(--background-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!canProceed}
                onClick={handleSubmitSale}
                className="flex-1 min-h-[48px] px-5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-[var(--text-primary)] text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-45"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isSubmitting ? 'Processing...' : 'Confirm Sale'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
