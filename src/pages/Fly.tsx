import React from 'react';
import { ArrowRight, Pause, Play } from 'lucide-react';
import { EnergyCard } from '../components/EnergyCard';
import { RocketArtwork } from '../components/RocketArtwork';
import {
  BASE_MINING_SPEED_PER_MINUTE,
  BASE_VIRTUAL_POWER_KW,
  DEFAULT_ENERGY_CONFIG,
} from '../config/constants';
import {
  calculateMiningSpeedPerMinute,
  calculateVirtualPowerKw,
  getRocketById,
} from '../config/rockets';
import { useApp } from '../context/AppContext';
import { calculateEnergyPercentage } from '../utils/calculations';
import {
  formatMultiplier,
  formatMuskCounter,
  formatTokensPerMinute,
  formatVirtualPowerFromKw,
} from '../utils/formatters';

export const Fly: React.FC = () => {
  const {
    mining,
    energy,
    rockets,
    liveSnapshot,
    toggleMining,
    isActionDisabled,
    isSubmitting,
    setActiveTab,
  } = useApp();

  const activeRocketId = mining?.activeRocketId ?? 'falcon-starter';
  const activeRocket =
    rockets.find((r) => r.id === activeRocketId) ?? getRocketById(activeRocketId);
  const multiplier = mining?.multiplier ?? activeRocket.multiplier;
  const baseSpeed = mining?.baseMiningRatePerMinute ?? BASE_MINING_SPEED_PER_MINUTE;
  const basePowerKw = mining?.basePowerKw ?? BASE_VIRTUAL_POWER_KW;
  const ratedPowerKw =
    mining?.powerOutputKw ?? calculateVirtualPowerKw(multiplier, basePowerKw);
  const speedPerMinute =
    mining?.miningRatePerMinute ?? calculateMiningSpeedPerMinute(multiplier, baseSpeed);

  const maxEnergy = energy?.max ?? DEFAULT_ENERGY_CONFIG.maxEnergy;
  const currentEnergy = Math.round(liveSnapshot.liveEnergy);
  const energyPct = calculateEnergyPercentage(currentEnergy, maxEnergy);
  const isLowEnergy = energyPct <= 20;

  const isActive = liveSnapshot.isMiningActive;
  const isEnergyPaused = liveSnapshot.isEnergyPaused;

  const statusLabel = !isActive
    ? 'MINING PAUSED'
    : isLowEnergy
      ? 'ENERGY LOW'
      : 'ACTIVE';

  return (
    <div className="space-y-4 sm:space-y-5 max-w-3xl mx-auto">
      {/* Main Full-Spacecraft Flight Stage on Pitch Black Space */}
      <section
        aria-label="Active Spacecraft Flight and Mining"
        className="relative rounded-3xl border border-[var(--border-primary)] bg-[var(--color-black)] px-4 py-5 sm:p-6 overflow-hidden"
      >
        <div className="relative z-10 flex flex-col items-center text-center">
          {/* ABOVE ROCKET: Active Rocket Name + Status Badge */}
          <div className="flex items-center justify-center gap-2.5 flex-wrap">
            <h1 className="font-display text-base sm:text-lg font-bold tracking-wide text-[var(--text-primary)]">
              {activeRocket.name}
            </h1>
            <span className="font-mono-tabular text-xs font-semibold text-[var(--accent-text)]">
              {formatMultiplier(multiplier)}
            </span>
            <span
              className={`font-mono-tabular text-xs font-bold inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${
                !isActive
                  ? 'bg-[var(--background-card)] border-[var(--border-strong)] text-[var(--text-secondary)]'
                  : isLowEnergy
                    ? 'bg-[var(--accent-tint)] border-[var(--accent-primary)] text-[var(--accent-text)]'
                    : 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--text-primary)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={isActive ? 'animate-power-indicator' : undefined}
              >
                {isActive ? '●' : '■'}
              </span>
              <span>{statusLabel}</span>
            </span>
          </div>

          {/* CENTER HERO: Complete Uncropped Flying Rocket (~55–65% mobile stage) */}
          <div className="w-full my-2">
            <RocketArtwork
              key={activeRocket.id}
              rocket={activeRocket}
              size="hero"
              animated={isActive}
              isActive={isActive}
              lowEnergy={isLowEnergy}
            />
          </div>

          {/* BELOW ROCKET: Live MUSK Counter + Mining Telemetry */}
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--text-secondary)]">
            LIVE MUSK MINED
          </p>
          <div className="mt-1 flex items-baseline justify-center gap-2 flex-wrap">
            <span className="font-mono-tabular text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
              {formatMuskCounter(liveSnapshot.totalMinedMusk)}
            </span>
            <span className="font-display text-sm sm:text-base font-bold text-[var(--accent-text)]">
              MUSK
            </span>
          </div>

          <div className="mt-4 w-full grid grid-cols-3 gap-2 rounded-2xl border border-[var(--border-primary)] bg-[var(--background-card)] p-3 text-center">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                Mining Speed
              </p>
              <p className="mt-0.5 font-mono-tabular text-sm sm:text-base font-bold text-[var(--text-primary)]">
                {isActive ? formatTokensPerMinute(speedPerMinute) : '0'}
                <span className="text-[10px] text-[var(--accent-text)] ml-1">MUSK/min</span>
              </p>
            </div>

            <div className="border-x border-[var(--border-primary)] px-2">
              <p className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                Virtual Power
              </p>
              <p className="mt-0.5 font-mono-tabular text-sm sm:text-base font-bold text-[var(--accent-text)]">
                {isActive ? formatVirtualPowerFromKw(liveSnapshot.livePowerKw) : '0 W'}
              </p>
            </div>

            <div>
              <p className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                Current Energy
              </p>
              <p className="mt-0.5 font-mono-tabular text-sm sm:text-base font-bold text-[var(--text-primary)]">
                {currentEnergy.toLocaleString('en-US')}
                <span className="text-[10px] text-[var(--text-secondary)] ml-0.5">
                  /{maxEnergy}
                </span>
              </p>
            </div>
          </div>

          <p className="mt-2.5 text-[11px] font-mono-tabular text-[var(--text-secondary)]">
            {isEnergyPaused
              ? 'Propulsion halted: energy exhausted — auto-resumes when recharged.'
              : `Rated Output: ${formatVirtualPowerFromKw(ratedPowerKw)} · ${formatTokensPerMinute(speedPerMinute)} MUSK/min`}
          </p>

          <div className="mt-4 w-full max-w-sm flex flex-col sm:flex-row items-stretch gap-2.5">
            <button
              type="button"
              onClick={toggleMining}
              disabled={isActionDisabled}
              className={`flex-1 min-h-[48px] px-5 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-45 disabled:cursor-not-allowed ${
                mining?.status === 'ACTIVE'
                  ? 'border border-[var(--border-strong)] bg-[var(--background-card)] hover:bg-[var(--background-elevated)] text-[var(--text-primary)]'
                  : 'bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-[var(--text-primary)]'
              }`}
            >
              {mining?.status === 'ACTIVE' ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4" />
              )}
              <span>
                {isSubmitting
                  ? 'Updating...'
                  : mining?.status === 'ACTIVE'
                    ? 'Pause Mining'
                    : 'Resume Mining'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('rockets')}
              className="min-h-[48px] px-4 py-3 rounded-xl border border-[var(--border-primary)] bg-[var(--background-card)] hover:border-[var(--accent-primary)] text-[var(--text-primary)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.98] transition-all"
            >
              <span>Rocket Hangar</span>
              <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-text)]" />
            </button>
          </div>
        </div>
      </section>

      {/* Energy Section */}
      <EnergyCard />
    </div>
  );
};
