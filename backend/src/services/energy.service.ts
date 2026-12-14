import { Decimal } from 'decimal.js';
import { EconomySettings, formatEnergyDisplay } from '../config/economy.js';
import { TxContext } from '../database/repository.js';
import { EnergyAccountRecord, MiningStatus } from '../types/domain.js';
import { clampDecimal, D } from '../utils/decimal.js';
import { secondsBetween } from '../utils/timestamps.js';

export interface EnergyStepResult {
  activeSeconds: Decimal;
  energyAvailableAfterKwh: Decimal;
  energyConsumedKwh: Decimal;
  energyRegeneratedKwh: Decimal;
  depletedDuringInterval: boolean;
  nextMiningStatus: MiningStatus;
  updatedEnergy: EnergyAccountRecord;
}

/**
 * Pure deterministic energy & active-mining-duration calculation from server timestamps.
 * Guarantees:
 * - Energy never goes negative.
 * - Energy never exceeds configured capacity.
 * - Mining pauses immediately upon exhaustion; no rewards accrue after exhaustion.
 * - Regeneration continues mathematically across cold starts or Render sleep.
 */
export function computeEnergyInterval(input: {
  energy: EnergyAccountRecord;
  miningStatus: MiningStatus;
  economy: EconomySettings;
  from: Date;
  to: Date;
}): {
  activeSeconds: Decimal;
  energyAvailableAfterKwh: Decimal;
  energyConsumedKwh: Decimal;
  energyRegeneratedKwh: Decimal;
  depletedDuringInterval: boolean;
  nextMiningStatus: MiningStatus;
} {
  const zero = D(0);
  const elapsedSeconds = secondsBetween(input.from, input.to);
  const capacity = D(input.economy.maxEnergyKwh);
  const startEnergy = clampDecimal(D(input.energy.energyAvailableKwh), zero, capacity);
  const regenPerHour = D(input.economy.energyRegenerationKwhPerHour);
  const consumePerHour = D(input.energy.consumptionPerHourKwh);
  const regenPerSec = regenPerHour.div(3600);
  const consumePerSec = consumePerHour.div(3600);

  if (elapsedSeconds.lte(0)) {
    const nextStatus: MiningStatus =
      input.miningStatus === 'ACTIVE' && startEnergy.lte(0) ? 'LOW_ENERGY' : input.miningStatus;
    return {
      activeSeconds: zero,
      energyAvailableAfterKwh: startEnergy,
      energyConsumedKwh: zero,
      energyRegeneratedKwh: zero,
      depletedDuringInterval: false,
      nextMiningStatus: nextStatus,
    };
  }

  // Blocked, paused, or already low-energy: zero mining consumption, apply regeneration only
  if (input.miningStatus !== 'ACTIVE' || input.economy.globalMiningPaused) {
    const rawRegen = regenPerSec.mul(elapsedSeconds);
    const nextEnergy = clampDecimal(startEnergy.plus(rawRegen), zero, capacity);
    const actualRegen = nextEnergy.minus(startEnergy);
    return {
      activeSeconds: zero,
      energyAvailableAfterKwh: nextEnergy,
      energyConsumedKwh: zero,
      energyRegeneratedKwh: actualRegen.gt(0) ? actualRegen : zero,
      depletedDuringInterval: false,
      nextMiningStatus: input.miningStatus,
    };
  }

  // Active mining, but already at zero energy -> pause immediately
  if (startEnergy.lte(0)) {
    const rawRegen = regenPerSec.mul(elapsedSeconds);
    const nextEnergy = clampDecimal(rawRegen, zero, capacity);
    return {
      activeSeconds: zero,
      energyAvailableAfterKwh: nextEnergy,
      energyConsumedKwh: zero,
      energyRegeneratedKwh: nextEnergy,
      depletedDuringInterval: true,
      nextMiningStatus: 'LOW_ENERGY',
    };
  }

  // Active mining with consumption <= regeneration: energy never depletes
  if (consumePerSec.lte(regenPerSec)) {
    const netGainPerSec = regenPerSec.minus(consumePerSec);
    const nextEnergy = clampDecimal(
      startEnergy.plus(netGainPerSec.mul(elapsedSeconds)),
      zero,
      capacity,
    );
    return {
      activeSeconds: elapsedSeconds,
      energyAvailableAfterKwh: nextEnergy,
      energyConsumedKwh: consumePerSec.mul(elapsedSeconds),
      energyRegeneratedKwh: regenPerSec.mul(elapsedSeconds),
      depletedDuringInterval: false,
      nextMiningStatus: 'ACTIVE',
    };
  }

  // Active mining with net drain > 0
  const netDrainPerSec = consumePerSec.minus(regenPerSec);
  const secondsToDeplete = startEnergy.div(netDrainPerSec);

  if (elapsedSeconds.lte(secondsToDeplete)) {
    const consumed = consumePerSec.mul(elapsedSeconds);
    const regenerated = regenPerSec.mul(elapsedSeconds);
    const nextEnergy = clampDecimal(
      startEnergy.minus(netDrainPerSec.mul(elapsedSeconds)),
      zero,
      capacity,
    );
    const depleted = nextEnergy.lte(0);
    return {
      activeSeconds: elapsedSeconds,
      energyAvailableAfterKwh: nextEnergy,
      energyConsumedKwh: consumed,
      energyRegeneratedKwh: regenerated,
      depletedDuringInterval: depleted,
      nextMiningStatus: depleted ? 'LOW_ENERGY' : 'ACTIVE',
    };
  }

  // Energy depleted mid-interval: mining stops at secondsToDeplete, then regen applies during idle remainder
  const activeSeconds = secondsToDeplete;
  const idleSeconds = elapsedSeconds.minus(secondsToDeplete);
  const consumed = consumePerSec.mul(activeSeconds);
  const regenDuringActive = regenPerSec.mul(activeSeconds);
  const regenDuringIdle = regenPerSec.mul(idleSeconds);
  const nextEnergy = clampDecimal(regenDuringIdle, zero, capacity);

  return {
    activeSeconds,
    energyAvailableAfterKwh: nextEnergy,
    energyConsumedKwh: consumed,
    energyRegeneratedKwh: regenDuringActive.plus(nextEnergy),
    depletedDuringInterval: true,
    nextMiningStatus: 'LOW_ENERGY',
  };
}

export async function settleEnergyInTx(
  tx: TxContext,
  userId: string,
  miningStatus: MiningStatus,
  economy: EconomySettings,
  now: Date,
): Promise<EnergyStepResult> {
  const energy = await tx.getEnergyAccount(userId, true);
  if (!energy) {
    throw new Error(`Energy account missing for user ${userId}`);
  }

  const interval = computeEnergyInterval({
    energy,
    miningStatus,
    economy,
    from: energy.lastSettledAt,
    to: now,
  });

  const updatedEnergy = await tx.upsertEnergyAccount({
    ...energy,
    energyCapacityKwh: economy.maxEnergyKwh,
    regenerationPerHourKwh: economy.energyRegenerationKwhPerHour,
    energyAvailableKwh: interval.energyAvailableAfterKwh.toDecimalPlaces(6).toString(),
    lastSettledAt: now,
    updatedAt: now,
  });

  return {
    ...interval,
    updatedEnergy,
  };
}

export function buildEnergyDto(energy: EnergyAccountRecord) {
  const available = D(energy.energyAvailableKwh);
  const consumption = D(energy.consumptionPerHourKwh);
  const regen = D(energy.regenerationPerHourKwh);
  const netDrain = consumption.minus(regen);

  const estimatedHoursRemaining =
    netDrain.gt(0) && available.gt(0) ? available.div(netDrain).toDecimalPlaces(2).toString() : null;

  return {
    energyAvailableKwh: energy.energyAvailableKwh,
    energyCapacityKwh: energy.energyCapacityKwh,
    energyConsumptionPerHour: energy.consumptionPerHourKwh,
    energyRegenerationPerHour: energy.regenerationPerHourKwh,
    estimatedHoursRemaining,
    display: formatEnergyDisplay(energy.energyAvailableKwh),
    lastUpdatedAtMs: energy.lastSettledAt.getTime(),
  };
}
