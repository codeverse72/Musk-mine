import React, { useState } from 'react';
import { RocketCard } from '../components/RocketCard';
import { RocketPurchaseHistory } from '../components/RocketPurchaseHistory';
import { getRocketById } from '../config/rockets';
import { useApp } from '../context/AppContext';
import {
  formatMultiplier,
  formatTokensPerMinute,
  formatUsdValue,
  formatVirtualPowerFromKw,
} from '../utils/formatters';

type RocketFilter = 'all' | 'owned' | 'available' | 'locked';

export const Rockets: React.FC = () => {
  const {
    rockets,
    mining,
    user,
    usdBalance,
    rocketPurchaseHistory,
    isActionDisabled,
    setSelectedUpgradeRocket,
  } = useApp();
  const [filter, setFilter] = useState<RocketFilter>('all');

  const ownedIds = mining?.ownedRocketIds ?? ['falcon-starter'];
  const activeId = mining?.activeRocketId ?? 'falcon-starter';
  const userLevel = user?.level ?? 1;
  const activeRocket = getRocketById(activeId);
  const activeSpeedPerMinute = mining?.miningRatePerMinute ?? activeRocket.miningRatePerMinute;
  const activePowerKw = mining?.powerOutputKw ?? activeRocket.powerOutputKw;
  const activeMultiplier = mining?.multiplier ?? activeRocket.multiplier;

  const pendingRocketIds = new Set(
    rocketPurchaseHistory.filter((p) => p.status === 'Pending').map((p) => p.rocketId),
  );

  const ownedCount = rockets.filter((r) => ownedIds.includes(r.id)).length;
  const lockedCount = rockets.filter(
    (r) => !ownedIds.includes(r.id) && userLevel < r.requiredLevel,
  ).length;
  const availableCount = rockets.filter(
    (r) => !ownedIds.includes(r.id) && userLevel >= r.requiredLevel,
  ).length;

  const filteredRockets = rockets.filter((rocket) => {
    const isOwned = ownedIds.includes(rocket.id);
    const isLocked = !isOwned && userLevel < rocket.requiredLevel;
    if (filter === 'owned') return isOwned;
    if (filter === 'available') return !isOwned && !isLocked;
    if (filter === 'locked') return isLocked;
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Marketplace Header */}
      <section className="rounded-3xl border border-[var(--border-primary)] bg-[var(--background-card)] p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--text-primary)] tracking-wide">
              ROCKET MARKETPLACE
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
              Scale your 1 GW (1,000,000 kW) base virtual power and 30 MUSK/min mining rate with
              real-money upgrades. Active:{' '}
              <span className="text-[var(--text-primary)] font-semibold">
                {activeRocket.name} ({formatMultiplier(activeMultiplier)})
              </span>
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs flex-wrap">
            <div>
              <p className="text-[var(--text-secondary)]">USD Balance</p>
              <p className="font-mono-tabular font-bold text-[var(--text-primary)] text-sm mt-0.5">
                {formatUsdValue(usdBalance)}
              </p>
            </div>
            <div className="border-l border-[var(--border-primary)] pl-4">
              <p className="text-[var(--text-secondary)]">Virtual Power</p>
              <p className="font-mono-tabular font-bold text-[var(--accent-text)] text-sm mt-0.5">
                {formatVirtualPowerFromKw(activePowerKw)}
              </p>
            </div>
            <div className="border-l border-[var(--border-primary)] pl-4">
              <p className="text-[var(--text-secondary)]">Speed</p>
              <p className="font-mono-tabular font-bold text-[var(--text-primary)] text-sm mt-0.5">
                {formatTokensPerMinute(activeSpeedPerMinute)} /min
              </p>
            </div>
            <div className="border-l border-[var(--border-primary)] pl-4">
              <p className="text-[var(--text-secondary)]">Owned</p>
              <p className="font-mono-tabular font-bold text-[var(--text-primary)] text-sm mt-0.5">
                {ownedCount} / {rockets.length}
              </p>
            </div>
          </div>
        </div>

        {/* Segmented Filter Controls: All, Owned, Available, Locked */}
        <div className="mt-4 flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--background-primary)] border border-[var(--border-primary)] w-fit">
          {(
            [
              { id: 'all', label: `All (${rockets.length})` },
              { id: 'owned', label: `Owned (${ownedCount})` },
              { id: 'available', label: `Available (${availableCount})` },
              { id: 'locked', label: `Locked (${lockedCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-[var(--accent-primary)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Rockets Grid */}
      {filteredRockets.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-primary)] bg-[var(--background-card)] p-8 text-center">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            No rockets match this filter
          </p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Switch tabs above to view your owned or available spacecraft.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {filteredRockets.map((rocket) => (
            <RocketCard
              key={rocket.id}
              rocket={rocket}
              activeSpeedPerMinute={activeSpeedPerMinute}
              activePowerKw={activePowerKw}
              isActive={rocket.id === activeId}
              isOwned={ownedIds.includes(rocket.id)}
              isPendingPayment={pendingRocketIds.has(rocket.id)}
              userLevel={userLevel}
              disabled={isActionDisabled}
              onSelect={setSelectedUpgradeRocket}
            />
          ))}
        </div>
      )}

      {/* Auditable Rocket Purchase Ledger */}
      <RocketPurchaseHistory records={rocketPurchaseHistory} />
    </div>
  );
};
