import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Info,
  ShieldCheck,
  Unlock,
  Wallet,
} from 'lucide-react';
import { DEFAULT_MIN_WITHDRAWAL_USDT, REQUIRED_DEPOSIT_USDT } from '../config/constants';
import { useApp } from '../context/AppContext';
import { useTelegram } from '../hooks/useTelegram';
import { DepositVerificationStatus } from '../types';
import { formatMuskCompact, formatUsdValue } from '../utils/formatters';
import { TransactionHistory } from './TransactionHistory';

function renderVerificationStatusMeta(status: DepositVerificationStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'verified':
      return { label: 'Verified', className: 'text-[var(--accent-text)]' };
    case 'pending_verification':
      return { label: 'Pending Verification', className: 'text-[var(--accent-text)]' };
    case 'rejected':
      return { label: 'Verification Failed', className: 'text-[var(--status-danger-text)]' };
    default:
      return { label: 'Not Verified', className: 'text-[var(--text-secondary)]' };
  }
}

export const WithdrawalCard: React.FC = () => {
  const {
    depositInfo,
    withdrawalEligibility,
    withdrawalHistory,
    liveSnapshot,
    usdBalance,
    pendingWithdrawalUsdt,
    submitDepositTx,
    submitWithdrawal,
    isActionDisabled,
    isSubmitting,
    connectionStatus,
    settings,
    showToast,
  } = useApp();
  const { haptic } = useTelegram(settings.hapticsEnabled);

  const [selectedNetworkId, setSelectedNetworkId] = useState<string>('ton');
  const [depositFormOpen, setDepositFormOpen] = useState<boolean>(false);
  const [txHashInput, setTxHashInput] = useState<string>('');
  const [copiedAddr, setCopiedAddr] = useState<boolean>(false);

  const [withdrawNetwork, setWithdrawNetwork] = useState<string>('USDT (TON)');
  const [withdrawAmount, setWithdrawAmount] = useState<string>('');
  const [withdrawAddress, setWithdrawAddress] = useState<string>('');

  useEffect(() => {
    if (depositInfo?.supportedNetworks.length) {
      const exists = depositInfo.supportedNetworks.some((n) => n.id === selectedNetworkId);
      if (!exists) setSelectedNetworkId(depositInfo.supportedNetworks[0].id);
    }
    if (depositInfo?.submittedTxHash && !txHashInput) {
      setTxHashInput(depositInfo.submittedTxHash);
    }
  }, [depositInfo, selectedNetworkId, txHashInput]);

  useEffect(() => {
    if (withdrawalEligibility?.supportedNetworks.length) {
      setWithdrawNetwork((prev) =>
        withdrawalEligibility.supportedNetworks.includes(prev)
          ? prev
          : withdrawalEligibility.supportedNetworks[0],
      );
    }
  }, [withdrawalEligibility]);

  const activeDepositNetwork =
    depositInfo?.supportedNetworks.find((n) => n.id === selectedNetworkId) ??
    depositInfo?.supportedNetworks[0];

  const verificationStatusMeta = renderVerificationStatusMeta(
    depositInfo?.verificationStatus ?? 'not_submitted',
  );

  const handleCopyDepositAddress = async () => {
    if (!activeDepositNetwork) return;
    try {
      await navigator.clipboard.writeText(activeDepositNetwork.depositAddress);
      setCopiedAddr(true);
      haptic('success');
      showToast('success', 'Verification deposit address copied.');
      window.setTimeout(() => setCopiedAddr(false), 2000);
    } catch {
      showToast('error', 'Failed to copy address.');
    }
  };

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDepositNetwork) return;
    const ok = await submitDepositTx(txHashInput, activeDepositNetwork.id);
    if (ok) {
      setDepositFormOpen(false);
    }
  };

  const isUnlocked = Boolean(withdrawalEligibility?.isUnlocked);
  const availableUsdt = usdBalance;
  const minUsdt = withdrawalEligibility?.minimumWithdrawalUsdt ?? DEFAULT_MIN_WITHDRAWAL_USDT;
  const requiredUsdt = depositInfo?.requiredAmountUsdt ?? REQUIRED_DEPOSIT_USDT;
  const refundCreditUsd = depositInfo?.refundCreditUsd ?? REQUIRED_DEPOSIT_USDT;

  const parsedWithdrawAmount = Number(withdrawAmount);
  const isWithdrawAmountValid =
    Number.isFinite(parsedWithdrawAmount) &&
    parsedWithdrawAmount >= minUsdt &&
    parsedWithdrawAmount <= availableUsdt;
  const isWithdrawAddressValid = withdrawAddress.trim().length >= 12;

  const handleWithdrawalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isWithdrawAmountValid || !isWithdrawAddressValid || isActionDisabled) return;
    const ok = await submitWithdrawal({
      amountUsdt: parsedWithdrawAmount,
      network: withdrawNetwork,
      destinationAddress: withdrawAddress.trim(),
    });
    if (ok) {
      setWithdrawAmount('');
      setWithdrawAddress('');
    }
  };

  return (
    <div className="space-y-5">
      {/* Account Balances Summary */}
      <section
        aria-label="Account Balances Summary"
        className="rounded-3xl border border-[var(--border-primary)] bg-[var(--background-card)] p-5 sm:p-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--text-secondary)]">
              AVAILABLE BALANCE
            </p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="font-mono-tabular text-3xl sm:text-4xl font-bold text-[var(--text-primary)]">
                {formatUsdValue(availableUsdt)}
              </span>
              <span className="font-display text-sm font-semibold text-[var(--accent-text)]">
                USD
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Proceeds from MUSK token sales and verified backend balance credits
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:gap-6 pt-3 sm:pt-0 border-t sm:border-t-0 border-[var(--border-primary)]">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                MUSK Token Balance
              </p>
              <p className="mt-1 font-mono-tabular text-sm sm:text-base font-bold text-[var(--text-primary)]">
                {formatMuskCompact(liveSnapshot.availableBalanceMusk)} MUSK
              </p>
            </div>
            <div className="border-l border-[var(--border-primary)] pl-4">
              <p className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                Pending Withdrawal
              </p>
              <p className="mt-1 font-mono-tabular text-sm sm:text-base font-bold text-[var(--accent-text)]">
                {formatUsdValue(pendingWithdrawalUsdt)} USD
              </p>
            </div>
          </div>
        </div>
      </section>

      {!isUnlocked ? (
        /* WITHDRAWAL VERIFICATION SCREEN */
        <section
          aria-label="Withdrawal Verification"
          className="rounded-3xl border border-[var(--border-primary)] bg-[var(--background-card)] p-5 sm:p-6"
        >
          <div className="flex items-start gap-3.5 pb-5 border-b border-[var(--border-primary)]">
            <div className="w-11 h-11 rounded-2xl bg-[var(--accent-tint)] border border-[var(--accent-primary)] text-[var(--text-primary)] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)] tracking-wide">
                WITHDRAWAL VERIFICATION
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">
                Complete a one-time ${requiredUsdt} USDT verification deposit. After successful
                verification, the ${refundCreditUsd} will be instantly credited back to your MUSK
                LABS USD balance.
              </p>
            </div>
          </div>

          {/* Exact Verification Parameters */}
          <div className="mt-5 rounded-2xl border border-[var(--border-primary)] bg-[var(--background-primary)] p-4 space-y-3 text-xs sm:text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--text-secondary)]">Verification amount</span>
              <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                ${requiredUsdt} USDT
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--text-secondary)]">Refund amount</span>
              <span className="font-mono-tabular font-bold text-[var(--accent-text)]">
                ${refundCreditUsd} USD balance credit
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-primary)]">
              <span className="text-[var(--text-secondary)]">Status</span>
              <span
                className={`font-semibold inline-flex items-center gap-1.5 ${verificationStatusMeta.className}`}
              >
                {depositInfo?.verificationStatus === 'pending_verification' && (
                  <Clock className="w-3.5 h-3.5" />
                )}
                {verificationStatusMeta.label}
              </span>
            </div>
          </div>

          {/* Non-fee Verification Explanation */}
          <div className="mt-4 rounded-xl border border-[var(--border-primary)] bg-[var(--background-primary)] p-3.5 flex items-start gap-2.5 text-xs text-[var(--text-secondary)] leading-relaxed">
            <Info className="w-4 h-4 text-[var(--accent-text)] shrink-0 mt-0.5" />
            <span>
              This ${requiredUsdt} USDT deposit is strictly a one-time wallet verification
              requirement,{' '}
              <strong className="text-[var(--text-primary)] font-semibold">
                not a withdrawal fee
              </strong>
              . Upon on-chain confirmation by the backend, ${refundCreditUsd}.00 USD is credited
              directly back into your MUSK LABS USD balance and withdrawals are activated.
            </span>
          </div>

          {/* Deposit Workflow Drawer */}
          {depositFormOpen && activeDepositNetwork ? (
            <form
              onSubmit={handleDepositSubmit}
              className="mt-5 rounded-2xl border border-[var(--border-strong)] bg-[var(--background-primary)] p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)] uppercase tracking-wide">
                  Submit ${requiredUsdt} USDT Verification Deposit
                </h3>
                <span className="font-mono-tabular text-xs text-[var(--accent-text)]">
                  Amount: {requiredUsdt}.00 USDT
                </span>
              </div>

              <div>
                <label
                  htmlFor="deposit-network-select"
                  className="block text-[11px] uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
                >
                  Select Network
                </label>
                <select
                  id="deposit-network-select"
                  value={selectedNetworkId}
                  onChange={(e) => setSelectedNetworkId(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--background-input)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                >
                  {depositInfo?.supportedNetworks.map((net) => (
                    <option key={net.id} value={net.id}>
                      {net.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <p className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                  Send Exactly {requiredUsdt} USDT To Verification Address
                </p>
                <div className="flex items-center gap-2">
                  <div className="flex-1 rounded-xl border border-[var(--border-primary)] bg-[var(--background-input)] px-3 py-2.5 text-xs font-mono-tabular text-[var(--text-primary)] truncate">
                    {activeDepositNetwork.depositAddress}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyDepositAddress}
                    aria-label="Copy verification deposit address"
                    className="min-h-[42px] min-w-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--background-card)] hover:border-[var(--accent-primary)] flex items-center justify-center text-[var(--text-primary)] shrink-0"
                  >
                    {copiedAddr ? (
                      <Check className="w-4 h-4 text-[var(--accent-text)]" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {activeDepositNetwork.memoNote && (
                  <p className="text-[11px] text-[var(--text-secondary)] mt-1.5">
                    {activeDepositNetwork.memoNote}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="deposit-tx-hash"
                  className="block text-[11px] uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
                >
                  Transaction Hash (TxID)
                </label>
                <input
                  id="deposit-tx-hash"
                  type="text"
                  value={txHashInput}
                  onChange={(e) => setTxHashInput(e.target.value)}
                  placeholder="Paste your on-chain transaction hash"
                  className="w-full h-11 px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--background-input)] text-xs font-mono-tabular text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setDepositFormOpen(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-[var(--border-primary)] bg-[var(--background-card)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isActionDisabled || txHashInput.trim().length < 16}
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-[var(--text-primary)] text-xs font-bold disabled:opacity-45"
                >
                  {isSubmitting ? 'Submitting...' : 'Submit Verification Tx Hash'}
                </button>
              </div>
            </form>
          ) : (
            <div className="mt-5">
              <button
                type="button"
                disabled={connectionStatus !== 'connected'}
                onClick={() => {
                  haptic('light');
                  setDepositFormOpen(true);
                }}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-[var(--text-primary)] text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-45 active:scale-[0.98] transition-all"
              >
                <Wallet className="w-4 h-4" />
                <span>
                  {depositInfo?.verificationStatus === 'pending_verification'
                    ? 'VIEW PENDING VERIFICATION'
                    : `VERIFY WITH $${requiredUsdt} USDT`}
                </span>
              </button>
            </div>
          )}
        </section>
      ) : (
        /* UNLOCKED WITHDRAWAL VIEW */
        <section
          aria-label="Withdrawal Request"
          className="rounded-3xl border border-[var(--accent-primary)] bg-[var(--background-card)] p-5 sm:p-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-5 border-b border-[var(--border-primary)]">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[var(--accent-primary)] text-[var(--text-primary)] flex items-center justify-center shrink-0">
                <Unlock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)] tracking-wide">
                  WITHDRAWAL UNLOCKED
                </h2>
                <p className="text-xs text-[var(--accent-text)] mt-0.5 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Verified via ${requiredUsdt} USDT deposit · ${refundCreditUsd} USD credited back
                    to your balance
                  </span>
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleWithdrawalSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="withdraw-network"
                  className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
                >
                  Payout Network
                </label>
                <select
                  id="withdraw-network"
                  value={withdrawNetwork}
                  onChange={(e) => setWithdrawNetwork(e.target.value)}
                  className="w-full h-12 px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--background-input)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                >
                  {(withdrawalEligibility?.supportedNetworks ?? ['USDT (TON)']).map((net) => (
                    <option key={net} value={net}>
                      {net}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <label htmlFor="withdraw-amount" className="font-medium text-[var(--text-primary)]">
                    Withdrawal Amount (USDT)
                  </label>
                  <span className="text-[var(--text-secondary)] font-mono-tabular">
                    Min: {minUsdt.toFixed(2)} USDT
                  </span>
                </div>
                <div className="relative">
                  <input
                    id="withdraw-amount"
                    type="text"
                    inputMode="decimal"
                    value={withdrawAmount}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === '' || /^\d*\.?\d{0,2}$/.test(v)) setWithdrawAmount(v);
                    }}
                    placeholder="0.00"
                    className="w-full h-12 pl-3.5 pr-16 rounded-xl border border-[var(--border-strong)] bg-[var(--background-input)] font-mono-tabular text-sm font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                  <button
                    type="button"
                    onClick={() => setWithdrawAmount(availableUsdt.toFixed(2))}
                    className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-[11px] font-mono-tabular font-semibold text-[var(--text-primary)]"
                  >
                    MAX
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="withdraw-address"
                className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
              >
                Destination Wallet Address
              </label>
              <input
                id="withdraw-address"
                type="text"
                value={withdrawAddress}
                onChange={(e) => setWithdrawAddress(e.target.value)}
                placeholder="Enter your USDT wallet address"
                className="w-full h-12 px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--background-input)] font-mono-tabular text-xs sm:text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>

            {withdrawAmount !== '' && parsedWithdrawAmount < minUsdt && (
              <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <AlertCircle className="w-4 h-4 shrink-0 text-[var(--text-primary)]" />
                <span>Minimum withdrawal requirement is {minUsdt.toFixed(2)} USDT.</span>
              </div>
            )}

            {withdrawAmount !== '' && parsedWithdrawAmount > availableUsdt && (
              <div className="flex items-center gap-2 text-xs text-[var(--status-danger-text)]">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Requested amount exceeds your available USD balance.</span>
              </div>
            )}

            <div className="flex items-start gap-2 text-[11px] text-[var(--text-secondary)]">
              <ShieldCheck className="w-4 h-4 text-[var(--accent-text)] shrink-0 mt-0.5" />
              <span>
                All withdrawal requests undergo server-side risk review and status tracking before
                settlement.
              </span>
            </div>

            <button
              type="submit"
              disabled={isActionDisabled || !isWithdrawAmountValid || !isWithdrawAddressValid}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-[var(--text-primary)] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.98] transition-all"
            >
              <span>
                {isSubmitting
                  ? 'Submitting Request...'
                  : connectionStatus !== 'connected'
                    ? 'Backend Disconnected'
                    : 'Request Withdrawal'}
              </span>
            </button>
          </form>
        </section>
      )}

      {/* Withdrawal History */}
      <TransactionHistory records={withdrawalHistory} />
    </div>
  );
};
