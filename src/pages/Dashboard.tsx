import React from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Gauge,
  Rocket,
  ShieldAlert,
  Unlock,
} from 'lucide-react';
import {
  BASE_MINING_SPEED_PER_MINUTE,
  BASE_VIRTUAL_POWER_KW,
  REQUIRED_DEPOSIT_USDT,
} from '../config/constants';
import {
  calculateMiningSpeedPerMinute,
  calculateVirtualPowerKw,
  getRocketById,
} from '../config/rockets';
import { useApp } from '../context/AppContext';
import {
  formatKilowattsRaw,
  formatMultiplier,
  formatMuskCounter,
  formatTokensPerMinute,
  formatUsdValue,
  formatVirtualEnergyWh,
  formatVirtualPowerFromKw,
} from '../utils/formatters';
import { EnergyCard } from '../components/EnergyCard';

export const Dashboard: React.FC = () => {
  const {
    mining,
    liveSnapshot,
    usdBalance,
    pendingWithdrawalUsdt,
    depositInfo,
    withdrawalEligibility,
    setActiveTab,
  } = useApp();

  const activeRocket = getRocketById(mining?.activeRocketId ?? 'falcon-starter');
  const multiplier = mining?.multiplier ?? activeRocket.multiplier;
  const baseSpeedPerMinute = mining?.baseMiningRatePerMinute ?? BASE_MINING_SPEED_PER_MINUTE;
  const basePowerKw = mining?.basePowerKw ?? BASE_VIRTUAL_POWER_KW;
  const ratedPowerKw =
    mining?.powerOutputKw ?? calculateVirtualPowerKw(multiplier, basePowerKw);
  const speedPerMinute =
    mining?.miningRatePerMinute ?? calculateMiningSpeedPerMinute(multiplier, baseSpeedPerMinute);

  const isActive = liveSnapshot.isMiningActive;
  const isEnergyPaused = liveSnapshot.isEnergyPaused;
  const livePowerKw = liveSnapshot.livePowerKw;
  const isUnlocked = Boolean(withdrawalEligibility?.isUnlocked);
  const depositStatus = depositInfo?.verificationStatus ?? 'not_submitted';
  const requiredUsdt = depositInfo?.requiredAmountUsdt ?? REQUIRED_DEPOSIT_USDT;
  const progressPct = isUnlocked ? 100 : depositStatus === 'pending_verification' ? 50 : 0;

  return (
    <div className="space-y-4 sm:space-y-5 max-w-3xl mx-auto">
      {/* 1. Total MUSK Balance */}
      <section
        aria-label="Total MUSK Balance"
        className="relative rounded-3xl border border-[var(--border-primary)] bg-[var(--background-card)] p-5 sm:p-7 text-center overflow-hidden"
      >
        <div className="relative z-10">
          <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[var(--text-secondary)]">
            TOTAL MUSK BALANCE
          </p>

          <div className="mt-2.5 flex items-baseline justify-center gap-2.5 flex-wrap">
            <span className="font-mono-tabular text-3xl sm:text-5xl font-bold tracking-tight text-[var(--text-primary)]">
              {formatMuskCounter(liveSnapshot.totalMinedMusk)}
            </span>
            <span className="font-display text-base sm:text-xl font-bold text-[var(--accent-text)] tracking-wider">
              MUSK
            </span>
          </div>

          <p className="mt-2 text-xs font-mono-tabular text-[var(--text-secondary)]">
            Available to Sell: {formatMuskCounter(liveSnapshot.availableBalanceMusk)} MUSK
          </p>
        </div>
      </section>

      {/* 2. Live Mining Speed & 3. Virtual Power Output */}
      <section aria-label="Power and Mining Telemetry" className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        {/* Live Mining Speed */}
        <div className="rounded-2xl border border-[var(--border-primary)] bg-[var(--background-card)] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Live Mining Speed
            </span>
            <Gauge className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
          </div>
          <p className="mt-2 font-mono-tabular text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            {isActive ? formatTokensPerMinute(speedPerMinute) : '0'}{' '}
            <span className="text-xs sm:text-sm font-semibold text-[var(--accent-text)]">
              MUSK/min
            </span>
          </p>
          <p className="mt-1.5 text-[11px] font-mono-tabular text-[var(--text-secondary)]">
            Rated: {formatTokensPerMinute(baseSpeedPerMinute)} × {formatMultiplier(multiplier)} ={' '}
            <span className="text-[var(--text-primary)]">
              {formatTokensPerMinute(speedPerMinute)}/min
            </span>
          </p>
        </div>

        {/* Virtual Power Output with Animated Live Power Indicator */}
        <div className="rounded-2xl border border-[var(--border-primary)] bg-[var(--background-card)] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Virtual Power Output
            </span>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono-tabular uppercase tracking-wider text-[var(--text-secondary)]">
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full ${
                  isActive
                    ? 'bg-[var(--accent-text)] animate-power-indicator'
                    : 'bg-[var(--border-strong)]'
                }`}
              />
              <span>{isActive ? 'ONLINE' : 'STANDBY'}</span>
              <Cpu className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
            </span>
          </div>

          <p className="mt-2 font-mono-tabular text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            {isActive ? formatVirtualPowerFromKw(livePowerKw) : '0 W'}
          </p>

          {/* Animated Live Power Bar */}
          <div className="mt-2.5 h-1.5 w-full rounded-full bg-[var(--background-primary)] border border-[var(--border-primary)] overflow-hidden">
            <div
              className={`h-full rounded-full bg-[var(--accent-primary)] transition-all duration-300 ${
                isActive ? 'w-full animate-power-indicator' : 'w-0'
              }`}
            />
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-[var(--text-secondary)]">
            <span>Rated: {formatKilowattsRaw(ratedPowerKw)}</span>
            <span>Used: {formatVirtualEnergyWh(liveSnapshot.liveEnergyConsumedWh)}</span>
          </div>
        </div>
      </section>

      {/* 4. Current Rocket & Mining Status (No Marketplace Cards on Dashboard) */}
      <section
        aria-label="Current Rocket and Mining Status"
        className="rounded-2xl border border-[var(--border-primary)] bg-[var(--background-card)] p-4 sm:p-5"
      >
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl border border-[var(--accent-primary)] bg-[var(--accent-tint)] flex items-center justify-center shrink-0">
              <Rocket className="w-5 h-5 text-[var(--text-primary)]" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Current Rocket
              </p>
              <p className="font-display text-base sm:text-lg font-bold text-[var(--text-primary)] truncate">
                {activeRocket.name}{' '}
                <span className="font-mono-tabular text-xs font-semibold text-[var(--accent-text)]">
                  ({formatMultiplier(multiplier)} · {formatVirtualPowerFromKw(ratedPowerKw)})
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-mono-tabular text-xs font-bold ${
                isActive
                  ? 'bg-[var(--accent-primary)] text-[var(--text-primary)]'
                  : 'bg-[var(--background-primary)] border border-[var(--border-primary)] text-[var(--text-secondary)]'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>{isActive ? 'ACTIVE' : isEnergyPaused ? 'PAUSED' : 'INACTIVE'}</span>
            </span>

            <button
              type="button"
              onClick={() => setActiveTab('fly')}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--background-primary)] hover:border-[var(--accent-primary)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1 transition-colors"
            >
              <span>FLY</span>
              <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-text)]" />
            </button>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
          Virtual game telemetry only — power stats drive in-game MUSK mining speed, not physical
          electricity or guaranteed cash returns.
        </p>
      </section>

      {/* 5. Energy Available */}
      <EnergyCard />

      {/* USD Wallet Balance */}
      <section
        aria-label="USD Wallet Balance"
        className="rounded-2xl border border-[var(--border-primary)] bg-[var(--background-card)] p-4 sm:p-5 flex items-center justify-between gap-4"
      >
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
            USD WALLET BALANCE
          </p>
          <div className="mt-1 flex items-baseline gap-2 flex-wrap">
            <span className="font-mono-tabular text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
              {formatUsdValue(usdBalance)}
            </span>
            <span className="text-xs font-medium text-[var(--text-secondary)]">USD</span>
          </div>
          {pendingWithdrawalUsdt > 0 && (
            <p className="mt-1 text-[11px] font-mono-tabular text-[var(--text-secondary)]">
              Pending Withdrawal: {formatUsdValue(pendingWithdrawalUsdt)} USD
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('sell')}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-[var(--text-primary)] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 active:scale-[0.97] transition-all whitespace-nowrap"
        >
          <span>SELL TOKENS</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </section>

      {/* Withdrawal Progress */}
      <section
        aria-label="Withdrawal Progress"
        className="rounded-2xl border border-[var(--border-primary)] bg-[var(--background-card)] p-4 sm:p-5"
      >
        {!isUnlocked ? (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[var(--accent-tint)] border border-[var(--accent-primary)] text-[var(--text-primary)] flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)]">
                    Withdrawal Verification
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    One-time ${requiredUsdt} USDT verification deposit (credited back to your USD
                    balance)
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('withdraw')}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-[var(--text-primary)] text-xs font-bold shrink-0 active:scale-[0.97] transition-all whitespace-nowrap"
              >
                VERIFY
              </button>
            </div>

            <div className="mt-3.5">
              <div className="flex items-center justify-between text-[11px] mb-1.5">
                <span className="text-[var(--text-secondary)]">Verification Progress</span>
                <span
                  className={`font-semibold ${
                    depositStatus === 'pending_verification'
                      ? 'text-[var(--accent-text)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {depositStatus === 'pending_verification' ? 'Pending Verification' : 'Not Verified'}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[var(--background-primary)] border border-[var(--border-primary)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[var(--accent-primary)] text-[var(--text-primary)] flex items-center justify-center shrink-0">
                <Unlock className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                  <span>WITHDRAWALS UNLOCKED</span>
                  <CheckCircle2 className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
                </p>
                <p className="text-xs font-mono-tabular text-[var(--text-secondary)] mt-0.5">
                  Available to withdraw:{' '}
                  <span className="text-[var(--text-primary)] font-semibold">
                    {formatUsdValue(usdBalance)} USD
                  </span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('withdraw')}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-[var(--text-primary)] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 active:scale-[0.97] transition-all whitespace-nowrap"
            >
              <span>WITHDRAW NOW</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
