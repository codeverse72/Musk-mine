import React from 'react';
import { Zap } from 'lucide-react';
import { DEFAULT_ENERGY_CONFIG } from '../config/constants';
import { useApp } from '../context/AppContext';
import { calculateEnergyPercentage } from '../utils/calculations';
import { formatVirtualEnergyWh } from '../utils/formatters';

export const EnergyCard: React.FC = () => {
  const { energy, liveSnapshot } = useApp();

  const maxEnergy = energy?.max ?? DEFAULT_ENERGY_CONFIG.maxEnergy;
  const currentEnergy = Math.round(liveSnapshot.liveEnergy);
  const percentage = calculateEnergyPercentage(currentEnergy, maxEnergy);
  const recoveryPerHour = energy?.recoveryPerHour ?? DEFAULT_ENERGY_CONFIG.recoveryPerHour;
  const consumptionPerHour = energy?.consumptionPerHour ?? DEFAULT_ENERGY_CONFIG.consumptionPerHour;

  const isLow = percentage <= 20;

  return (
    <section
      aria-label="Energy Available"
      className="rounded-2xl border border-[var(--border-primary)] bg-[var(--background-card)] p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center border border-[var(--accent-primary)] bg-[var(--accent-tint)] text-[var(--text-primary)]">
            <Zap className="w-4.5 h-4.5" />
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
              ENERGY AVAILABLE
            </h2>
            <p className="font-mono-tabular text-base sm:text-lg font-bold text-[var(--text-primary)] mt-0.5">
              {currentEnergy.toLocaleString('en-US')} / {maxEnergy.toLocaleString('en-US')} kWh
            </p>
          </div>
        </div>

        <div className="text-right">
          <span
            className={`font-mono-tabular text-lg font-bold ${
              isLow ? 'text-[var(--text-secondary)]' : 'text-[var(--text-primary)]'
            }`}
          >
            {percentage}%
          </span>
          <p className="text-[11px] font-mono-tabular text-[var(--text-secondary)] mt-0.5">
            +{recoveryPerHour} kWh/hr · -{consumptionPerHour} kWh/hr
          </p>
        </div>
      </div>

      {/* Corporate Blue Energy Progress Bar */}
      <div
        role="progressbar"
        aria-valuenow={percentage}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Stored energy cell capacity"
        className="mt-3.5 h-2.5 w-full rounded-full bg-[var(--background-primary)] border border-[var(--border-primary)] overflow-hidden"
      >
        <div
          className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-300 ease-out"
          style={{ width: `${percentage}%` }}
        />
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)] flex-wrap">
        <span>
          {liveSnapshot.isEnergyPaused
            ? 'Energy exhausted · Auto-paused until recharged'
            : currentEnergy >= maxEnergy
              ? 'Core cells at full capacity'
              : liveSnapshot.isMiningActive
                ? 'Active mining · Consuming cell energy'
                : 'Mining paused · Recharging cells'}
        </span>
        <span className="font-mono-tabular text-[var(--text-primary)]">
          Virtual Consumed: {formatVirtualEnergyWh(liveSnapshot.liveEnergyConsumedWh)}
        </span>
      </div>
    </section>
  );
};
