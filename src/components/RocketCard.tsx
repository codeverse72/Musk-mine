import React from 'react';
import { ArrowUpRight, Check, Clock, Lock, ShoppingBag } from 'lucide-react';
import { RocketConfig } from '../types';
import {
  formatKilowattsRaw,
  formatMultiplier,
  formatRocketPrice,
  formatTokensPerMinute,
  formatVirtualPowerFromKw,
} from '../utils/formatters';
import { RocketArtwork } from './RocketArtwork';

interface RocketCardProps {
  rocket: RocketConfig;
  activeSpeedPerMinute: number;
  activePowerKw: number;
  isActive: boolean;
  isOwned: boolean;
  isPendingPayment: boolean;
  userLevel: number;
  disabled: boolean;
  onSelect: (rocket: RocketConfig) => void;
}

export const RocketCard: React.FC<RocketCardProps> = ({
  rocket,
  activeSpeedPerMinute,
  activePowerKw,
  isActive,
  isOwned,
  isPendingPayment,
  userLevel,
  disabled,
  onSelect,
}) => {
  const meetsLevel = userLevel >= rocket.requiredLevel;
  const isLocked = !isOwned && !meetsLevel;

  const ownershipLabel = isActive
    ? 'ACTIVE'
    : isOwned
      ? 'OWNED'
      : isPendingPayment
        ? 'PENDING'
        : isLocked
          ? 'LOCKED'
          : 'AVAILABLE';

  const speedGainPerMinute = Number((rocket.miningRatePerMinute - activeSpeedPerMinute).toFixed(2));
  const powerGainKw = Math.round(rocket.powerOutputKw - activePowerKw);

  return (
    <article
      className={`rounded-2xl border p-4 flex flex-col justify-between transition-colors bg-[var(--background-card)] ${
        isActive
          ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]'
          : 'border-[var(--border-primary)] hover:border-[var(--border-strong)]'
      }`}
    >
      <div>
        {/* Top Row: Artwork + Name + Ownership */}
        <div className="flex items-start gap-3.5">
          <div className="rounded-xl border border-[var(--border-primary)] bg-[var(--background-primary)] p-1.5 shrink-0">
            <RocketArtwork rocket={rocket} size="card" isActive={isActive} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[var(--text-secondary)] truncate">
                  {rocket.tierLabel}
                </p>
                <h3 className="font-display text-base font-bold text-[var(--text-primary)] truncate mt-0.5">
                  {rocket.name}
                </h3>
              </div>

              <span
                className={`px-2 py-0.5 rounded text-[10px] font-mono-tabular font-semibold uppercase tracking-wider shrink-0 border ${
                  isActive
                    ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                    : isOwned
                      ? 'bg-[var(--background-elevated)] border-[var(--border-strong)] text-[var(--text-primary)]'
                      : isPendingPayment
                        ? 'bg-[var(--accent-tint)] border-[var(--accent-primary)] text-[var(--accent-text)]'
                        : 'bg-[var(--background-primary)] border-[var(--border-primary)] text-[var(--text-secondary)]'
                }`}
              >
                {ownershipLabel}
              </span>
            </div>

            <p className="mt-2 text-xs text-[var(--text-secondary)] line-clamp-2">
              {rocket.description}
            </p>
          </div>
        </div>

        {/* Price, Power Output, Multiplier & Mining Speed */}
        <div className="mt-4 pt-3.5 border-t border-[var(--border-primary)] grid grid-cols-2 gap-2.5">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
              Purchase Price
            </p>
            <p className="mt-0.5 font-mono-tabular text-xl font-bold text-[var(--text-primary)]">
              {formatRocketPrice(rocket.priceUsd)}
            </p>
            <p className="text-[10px] font-mono-tabular text-[var(--text-secondary)] mt-0.5">
              {formatMultiplier(rocket.multiplier)} · -{rocket.energyConsumptionPerHour} kWh/hr
            </p>
          </div>

          <div className="text-right">
            <p className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
              Power &amp; Speed
            </p>
            <p className="mt-0.5 font-mono-tabular text-base font-bold text-[var(--accent-text)]">
              {formatVirtualPowerFromKw(rocket.powerOutputKw)}
            </p>
            <p className="text-[11px] font-mono-tabular text-[var(--text-primary)] mt-0.5">
              {formatTokensPerMinute(rocket.miningRatePerMinute)} MUSK/min
            </p>
          </div>
        </div>

        <p className="mt-1.5 text-[10px] font-mono-tabular text-[var(--text-secondary)] text-right">
          {formatKilowattsRaw(rocket.powerOutputKw)} virtual power
        </p>

        {/* Explicit Power & Speed Boost vs Active Rocket */}
        {!isActive && (
          <div className="mt-2.5 rounded-xl border border-[var(--border-primary)] bg-[var(--background-primary)] px-3 py-2 flex items-center justify-between text-[11px] font-mono-tabular">
            <span className="text-[var(--text-secondary)]">Vs. Active</span>
            <span
              className={
                speedGainPerMinute > 0
                  ? 'font-semibold text-[var(--accent-text)]'
                  : 'text-[var(--text-secondary)]'
              }
            >
              {speedGainPerMinute > 0
                ? `+${formatVirtualPowerFromKw(powerGainKw)} · +${formatTokensPerMinute(speedGainPerMinute)}/min`
                : speedGainPerMinute < 0
                  ? `${formatTokensPerMinute(speedGainPerMinute)} MUSK/min`
                  : 'Same output'}
            </span>
          </div>
        )}
      </div>

      {/* Action Footer */}
      <div className="mt-4">
        {isActive ? (
          <div className="min-h-[44px] w-full rounded-xl border border-[var(--accent-primary)] bg-[var(--accent-tint)] text-[var(--text-primary)] text-xs font-semibold flex items-center justify-center gap-1.5">
            <Check className="w-4 h-4 text-[var(--accent-text)]" />
            <span>Active Rocket</span>
          </div>
        ) : isPendingPayment ? (
          <div className="min-h-[44px] w-full rounded-xl border border-[var(--accent-primary)] bg-[var(--background-primary)] text-[var(--accent-text)] text-xs font-semibold flex items-center justify-center gap-1.5 px-3">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Payment Pending Verification</span>
          </div>
        ) : isLocked ? (
          <div className="min-h-[44px] w-full rounded-xl border border-[var(--border-primary)] bg-[var(--background-primary)] text-[var(--text-secondary)] text-xs font-medium flex items-center justify-center gap-1.5 px-3">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Requires Level {rocket.requiredLevel}</span>
          </div>
        ) : isOwned ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onSelect(rocket)}
            className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--background-elevated)] hover:border-[var(--accent-primary)] text-[var(--text-primary)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span>Activate Rocket</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onSelect(rocket)}
            className="min-h-[44px] w-full rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-[var(--text-primary)] text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>BUY ROCKET</span>
          </button>
        )}
      </div>
    </article>
  );
};
