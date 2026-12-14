import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { getRocketById } from '../config/rockets';
import { useApp } from '../context/AppContext';
import { useTelegram } from '../hooks/useTelegram';
import { RocketPaymentMethod } from '../types';
import {
  formatKilowattsRaw,
  formatMultiplier,
  formatRocketPrice,
  formatTokensPerMinute,
  formatUsdValue,
  formatVirtualPowerFromKw,
} from '../utils/formatters';
import { RocketArtwork } from './RocketArtwork';

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `rkt_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export const RocketUpgradeModal: React.FC = () => {
  const {
    selectedUpgradeRocket,
    setSelectedUpgradeRocket,
    mining,
    rocketPaymentConfig,
    usdBalance,
    purchaseRocket,
    activateOwnedRocket,
    isSubmitting,
    connectionStatus,
    settings,
    showToast,
  } = useApp();
  const { haptic } = useTelegram(settings.hapticsEnabled);

  const [paymentMethod, setPaymentMethod] = useState<RocketPaymentMethod>('usdt');
  const [selectedNetworkId, setSelectedNetworkId] = useState<string>('ton');
  const [txHash, setTxHash] = useState<string>('');
  const [copiedAddr, setCopiedAddr] = useState<boolean>(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => createIdempotencyKey());

  useEffect(() => {
    if (!selectedUpgradeRocket) return;
    setIdempotencyKey(createIdempotencyKey());
    setTxHash('');
    setCopiedAddr(false);
    const defaultNet = rocketPaymentConfig?.supportedNetworks[0]?.id ?? 'ton';
    setSelectedNetworkId(defaultNet);
    if (rocketPaymentConfig?.usdtEnabled === false && rocketPaymentConfig?.usdWalletEnabled) {
      setPaymentMethod('usd_wallet');
    } else {
      setPaymentMethod('usdt');
    }
  }, [selectedUpgradeRocket, rocketPaymentConfig]);

  useEffect(() => {
    if (!selectedUpgradeRocket) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) setSelectedUpgradeRocket(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [selectedUpgradeRocket, isSubmitting, setSelectedUpgradeRocket]);

  if (!selectedUpgradeRocket) return null;

  const currentRocket = getRocketById(mining?.activeRocketId ?? 'falcon-starter');
  const isOwned = mining?.ownedRocketIds.includes(selectedUpgradeRocket.id) ?? false;
  const isBackendReady = connectionStatus === 'connected';
  const usdWalletEnabled = Boolean(rocketPaymentConfig?.usdWalletEnabled);
  const usdtEnabled = rocketPaymentConfig?.usdtEnabled ?? true;

  const activeNetwork =
    rocketPaymentConfig?.supportedNetworks.find((n) => n.id === selectedNetworkId) ??
    rocketPaymentConfig?.supportedNetworks[0];

  const priceUsd = selectedUpgradeRocket.priceUsd;
  const hasSufficientUsdBalance = usdBalance >= priceUsd;
  const remainingUsdBalance = usdBalance - priceUsd;
  const isTxHashValid = txHash.trim().length >= 16;

  const speedDeltaPerMin = Number(
    (selectedUpgradeRocket.miningRatePerMinute - currentRocket.miningRatePerMinute).toFixed(2),
  );

  const canConfirmPurchase =
    isBackendReady &&
    !isSubmitting &&
    (isOwned ||
      (paymentMethod === 'usd_wallet' && usdWalletEnabled && hasSufficientUsdBalance) ||
      (paymentMethod === 'usdt' && usdtEnabled && Boolean(activeNetwork) && isTxHashValid));

  const handleCopyAddress = async () => {
    if (!activeNetwork) return;
    try {
      await navigator.clipboard.writeText(activeNetwork.treasuryAddress);
      setCopiedAddr(true);
      haptic('success');
      showToast('success', 'USDT treasury address copied.');
      window.setTimeout(() => setCopiedAddr(false), 2000);
    } catch {
      showToast('error', 'Could not copy address.');
    }
  };

  const handleConfirm = async () => {
    if (!canConfirmPurchase) return;
    if (isOwned) {
      await activateOwnedRocket(selectedUpgradeRocket.id);
      return;
    }
    await purchaseRocket({
      rocketId: selectedUpgradeRocket.id,
      paymentMethod,
      idempotencyKey,
      networkId: paymentMethod === 'usdt' ? activeNetwork?.id : undefined,
      txHash: paymentMethod === 'usdt' ? txHash.trim() : undefined,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="purchase-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--background-primary)]/85 backdrop-blur-sm p-0 sm:p-4"
      onClick={() => !isSubmitting && setSelectedUpgradeRocket(null)}
    >
      <div
        className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[var(--border-strong)] bg-[var(--background-card)] p-5 sm:p-6 pb-safe shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-[var(--border-strong)] mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[var(--accent-text)]">
              {isOwned ? 'Switch Active Rocket' : 'Confirm Rocket Purchase'}
            </p>
            <h2
              id="purchase-modal-title"
              className="font-display text-xl font-bold text-[var(--text-primary)] mt-0.5"
            >
              {selectedUpgradeRocket.name}
            </h2>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => setSelectedUpgradeRocket(null)}
            aria-label="Close purchase confirmation"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--background-elevated)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Rocket Summary */}
        <div className="mt-4 flex items-center gap-4 rounded-2xl border border-[var(--border-primary)] bg-[var(--background-primary)] p-3.5">
          <RocketArtwork rocket={selectedUpgradeRocket} size="modal" isActive />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-[var(--text-secondary)]">
              {selectedUpgradeRocket.tierLabel}
            </p>
            <p className="text-xs text-[var(--text-primary)] mt-1">
              {selectedUpgradeRocket.description}
            </p>
          </div>
        </div>

        {/* Price, Power Output, Multiplier, Speed & Energy Comparison */}
        <div className="mt-4 rounded-2xl border border-[var(--border-primary)] bg-[var(--background-primary)] p-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-secondary)]">Purchase Price</span>
            <span className="font-mono-tabular text-base font-bold text-[var(--text-primary)]">
              {isOwned ? 'Owned' : `${formatRocketPrice(priceUsd)} USD`}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[var(--text-secondary)]">Multiplier</span>
            <div className="flex items-center gap-1.5 font-mono-tabular">
              <span className="text-[var(--text-secondary)]">
                {formatMultiplier(currentRocket.multiplier)}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              <span className="font-bold text-[var(--text-primary)]">
                {formatMultiplier(selectedUpgradeRocket.multiplier)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[var(--text-secondary)]">Virtual Power</span>
            <div className="flex items-center gap-1.5 font-mono-tabular">
              <span className="text-[var(--text-secondary)]">
                {formatVirtualPowerFromKw(currentRocket.powerOutputKw)}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              <span className="font-bold text-[var(--accent-text)]">
                {formatVirtualPowerFromKw(selectedUpgradeRocket.powerOutputKw)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[var(--text-secondary)]">Power Rating (kW)</span>
            <span className="font-mono-tabular text-[var(--text-primary)]">
              {formatKilowattsRaw(selectedUpgradeRocket.powerOutputKw)}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[var(--text-secondary)]">Mining Speed</span>
            <div className="flex items-center gap-1.5 font-mono-tabular">
              <span className="text-[var(--text-secondary)]">
                {formatTokensPerMinute(currentRocket.miningRatePerMinute)}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              <span className="font-bold text-[var(--accent-text)]">
                {formatTokensPerMinute(selectedUpgradeRocket.miningRatePerMinute)} MUSK/min
              </span>
            </div>
          </div>

          {speedDeltaPerMin > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Speed Boost</span>
              <span className="font-mono-tabular font-semibold text-[var(--accent-text)]">
                +{formatTokensPerMinute(speedDeltaPerMin)} MUSK/min faster
              </span>
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className="text-[var(--text-secondary)]">Cell Energy Draw</span>
            <span className="font-mono-tabular text-[var(--text-primary)]">
              -{currentRocket.energyConsumptionPerHour} → -
              {selectedUpgradeRocket.energyConsumptionPerHour} kWh/hr
            </span>
          </div>
        </div>

        {/* Payment Method Selector (Only for unowned paid rockets) */}
        {!isOwned && (
          <div className="mt-4 space-y-3">
            <p className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-secondary)]">
              Payment Method (Real Money Only)
            </p>

            <div className="grid grid-cols-2 gap-2">
              {usdtEnabled && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('usdt')}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    paymentMethod === 'usdt'
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--text-primary)]'
                      : 'border-[var(--border-primary)] bg-[var(--background-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>USDT (On-Chain)</span>
                </button>
              )}

              {usdWalletEnabled && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('usd_wallet')}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    paymentMethod === 'usd_wallet'
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--text-primary)]'
                      : 'border-[var(--border-primary)] bg-[var(--background-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>USD Balance</span>
                </button>
              )}
            </div>

            {paymentMethod === 'usdt' && activeNetwork && (
              <div className="rounded-2xl border border-[var(--border-primary)] bg-[var(--background-primary)] p-3.5 space-y-3">
                <div>
                  <label
                    htmlFor="rocket-pay-network"
                    className="block text-[11px] uppercase tracking-wider text-[var(--text-secondary)] mb-1"
                  >
                    USDT Network
                  </label>
                  <select
                    id="rocket-pay-network"
                    value={selectedNetworkId}
                    onChange={(e) => setSelectedNetworkId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--background-input)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  >
                    {rocketPaymentConfig?.supportedNetworks.map((net) => (
                      <option key={net.id} value={net.id}>
                        {net.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <p className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Send {priceUsd.toFixed(2)} USDT To Treasury
                  </p>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 rounded-xl border border-[var(--border-primary)] bg-[var(--background-input)] px-3 py-2 text-xs font-mono-tabular text-[var(--text-primary)] truncate">
                      {activeNetwork.treasuryAddress}
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyAddress}
                      aria-label="Copy treasury address"
                      className="min-h-[38px] min-w-[38px] rounded-xl border border-[var(--border-strong)] bg-[var(--background-card)] flex items-center justify-center text-[var(--text-primary)] shrink-0"
                    >
                      {copiedAddr ? (
                        <Check className="w-4 h-4 text-[var(--accent-text)]" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  <p className="mt-1 text-[10px] font-mono-tabular text-[var(--text-secondary)] truncate">
                    Contract: {activeNetwork.tokenContract}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="rocket-tx-hash"
                    className="block text-[11px] uppercase tracking-wider text-[var(--text-secondary)] mb-1"
                  >
                    Transaction Hash (TxID)
                  </label>
                  <input
                    id="rocket-tx-hash"
                    type="text"
                    value={txHash}
                    onChange={(e) => setTxHash(e.target.value)}
                    placeholder="Paste on-chain USDT tx hash"
                    className="w-full h-10 px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--background-input)] text-xs font-mono-tabular text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
              </div>
            )}

            {paymentMethod === 'usd_wallet' && (
              <div className="rounded-2xl border border-[var(--border-primary)] bg-[var(--background-primary)] p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">Available USD Wallet</span>
                  <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                    {formatUsdValue(usdBalance)} USD
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">Remaining After Purchase</span>
                  <span
                    className={`font-mono-tabular font-semibold ${
                      hasSufficientUsdBalance
                        ? 'text-[var(--accent-text)]'
                        : 'text-[var(--status-danger-text)]'
                    }`}
                  >
                    {hasSufficientUsdBalance
                      ? `${formatUsdValue(remainingUsdBalance)} USD`
                      : 'Insufficient USD balance'}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Security & Verification Notice */}
        {!isBackendReady ? (
          <div className="mt-3 rounded-xl border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] p-3 flex items-start gap-2.5 text-xs text-[var(--status-danger-text)]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Backend connection is unavailable. Purchases are disabled until reconnected.</span>
          </div>
        ) : (
          <div className="mt-3 flex items-start gap-2 text-[11px] text-[var(--text-secondary)]">
            <ShieldCheck className="w-4 h-4 text-[var(--accent-text)] shrink-0 mt-0.5" />
            <span>
              {isOwned
                ? 'Switching active rockets preserves all accumulated MUSK tokens without stacking multipliers.'
                : paymentMethod === 'usdt'
                  ? 'Rockets activate only after backend verification confirms your USDT payment. Virtual power does not guarantee cash returns.'
                  : 'Purchase is verified atomically by the backend. Virtual power increases in-game MUSK mining speed only and does not guarantee cash returns.'}
            </span>
          </div>
        )}

        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => setSelectedUpgradeRocket(null)}
            className="min-h-[48px] px-4 rounded-xl border border-[var(--border-primary)] bg-[var(--background-primary)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-sm font-medium transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canConfirmPurchase}
            onClick={handleConfirm}
            className="flex-1 min-h-[48px] px-5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-[var(--text-primary)] text-sm font-bold disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.98] transition-all"
          >
            {isSubmitting
              ? 'Processing...'
              : isOwned
                ? 'Activate Rocket'
                : paymentMethod === 'usdt'
                  ? `Submit USDT Order ($${priceUsd.toFixed(2)})`
                  : `Pay ${formatRocketPrice(priceUsd)} USD`}
          </button>
        </div>
      </div>
    </div>
  );
};
