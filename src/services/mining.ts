import { EnergyState, MiningState } from '../types';

const MS_PER_HOUR = 3_600_000;
const MS_PER_MINUTE = 60_000;
const AUTO_RESUME_ENERGY_THRESHOLD = 1;

export interface LiveMiningSnapshot {
  totalMinedMusk: number;
  availableBalanceMusk: number;
  liveEnergy: number;
  livePowerKw: number;
  ratedPowerKw: number;
  liveEnergyConsumedWh: number;
  isMiningActive: boolean;
  isEnergyPaused: boolean;
  elapsedSeconds: number;
}

/**
 * Pure timestamp-based calculation so passive mining, virtual power, and energy levels
 * remain deterministic across backgrounding, Mini App closes, and re-opens.
 * Never fabricates tokens or energy consumption when manually paused or energy-exhausted.
 */
export function computeLiveMiningSnapshot(
  mining: MiningState,
  energy: EnergyState,
  nowMs: number,
): LiveMiningSnapshot {
  const safeElapsedMs = Math.max(0, nowMs - mining.lastSyncedAtMs);
  const safeEnergyElapsedMs = Math.max(0, nowMs - energy.lastUpdatedAtMs);
  const simMs = Math.min(safeElapsedMs, safeEnergyElapsedMs);

  const recoveryPerMs =
    typeof energy.recoveryPerHour === 'number' && energy.recoveryPerHour >= 0
      ? energy.recoveryPerHour / MS_PER_HOUR
      : energy.recoveryPerMinute / MS_PER_MINUTE;

  const consumptionPerMs =
    mining.status === 'ACTIVE' ? Math.max(0, energy.consumptionPerHour) / MS_PER_HOUR : 0;

  const ratePerHour =
    mining.miningRatePerHour > 0
      ? mining.miningRatePerHour
      : (mining.miningRatePerMinute || 30) * 60;

  const ratedPowerKw =
    mining.powerOutputKw > 0
      ? mining.powerOutputKw
      : Math.round((mining.basePowerKw || 1_000_000) * (mining.multiplier || 1));

  let activeDurationMs = 0;
  let liveEnergy = Math.max(0, Math.min(energy.max, energy.current));
  let isMiningActive = false;

  if (mining.status !== 'ACTIVE') {
    activeDurationMs = 0;
    liveEnergy = Math.min(energy.max, energy.current + recoveryPerMs * safeEnergyElapsedMs);
    isMiningActive = false;
  } else if (consumptionPerMs <= recoveryPerMs) {
    const netGainPerMs = recoveryPerMs - consumptionPerMs;
    if (energy.current > 0) {
      activeDurationMs = simMs;
      liveEnergy = Math.min(energy.max, energy.current + netGainPerMs * safeEnergyElapsedMs);
      isMiningActive = true;
    } else if (recoveryPerMs <= 0) {
      activeDurationMs = 0;
      liveEnergy = 0;
      isMiningActive = false;
    } else {
      const resumeThreshold = Math.min(energy.max, AUTO_RESUME_ENERGY_THRESHOLD);
      const tRecharge = resumeThreshold / recoveryPerMs;
      if (simMs < tRecharge) {
        activeDurationMs = 0;
        liveEnergy = Math.min(energy.max, simMs * recoveryPerMs);
        isMiningActive = false;
      } else {
        activeDurationMs = simMs - tRecharge;
        liveEnergy = Math.min(energy.max, resumeThreshold + activeDurationMs * netGainPerMs);
        isMiningActive = true;
      }
    }
  } else {
    const netDrainPerMs = consumptionPerMs - recoveryPerMs;
    const resumeThreshold = Math.min(energy.max, AUTO_RESUME_ENERGY_THRESHOLD);

    if (energy.current > 0) {
      const msUntilDepleted = energy.current / netDrainPerMs;
      if (simMs <= msUntilDepleted) {
        activeDurationMs = simMs;
        liveEnergy = Math.max(0, energy.current - netDrainPerMs * simMs);
        isMiningActive = liveEnergy > 0.0001;
      } else if (recoveryPerMs <= 0) {
        activeDurationMs = msUntilDepleted;
        liveEnergy = 0;
        isMiningActive = false;
      } else {
        const remAfterDeplete = simMs - msUntilDepleted;
        const tRecharge = resumeThreshold / recoveryPerMs;
        const tDrain = resumeThreshold / netDrainPerMs;
        const cycleMs = tRecharge + tDrain;
        const fullCycles = Math.floor(remAfterDeplete / cycleMs);
        const cycleRem = remAfterDeplete % cycleMs;

        if (cycleRem < tRecharge) {
          activeDurationMs = msUntilDepleted + fullCycles * tDrain;
          liveEnergy = Math.min(energy.max, cycleRem * recoveryPerMs);
          isMiningActive = false;
        } else {
          const activeInPartial = cycleRem - tRecharge;
          activeDurationMs = msUntilDepleted + fullCycles * tDrain + activeInPartial;
          liveEnergy = Math.max(0, resumeThreshold - activeInPartial * netDrainPerMs);
          isMiningActive = liveEnergy > 0.0001;
        }
      }
    } else if (recoveryPerMs <= 0) {
      activeDurationMs = 0;
      liveEnergy = 0;
      isMiningActive = false;
    } else {
      const tRecharge = resumeThreshold / recoveryPerMs;
      const tDrain = resumeThreshold / netDrainPerMs;
      const cycleMs = tRecharge + tDrain;
      const fullCycles = Math.floor(simMs / cycleMs);
      const cycleRem = simMs % cycleMs;

      if (cycleRem < tRecharge) {
        activeDurationMs = fullCycles * tDrain;
        liveEnergy = Math.min(energy.max, cycleRem * recoveryPerMs);
        isMiningActive = false;
      } else {
        const activeInPartial = cycleRem - tRecharge;
        activeDurationMs = fullCycles * tDrain + activeInPartial;
        liveEnergy = Math.max(0, resumeThreshold - activeInPartial * netDrainPerMs);
        isMiningActive = liveEnergy > 0.0001;
      }
    }
  }

  const activeHours = activeDurationMs / MS_PER_HOUR;
  const minedSinceSync = activeHours * ratePerHour;
  const energyConsumedSinceSyncWh = activeHours * (ratedPowerKw * 1000);
  const isEnergyPaused = mining.status === 'ACTIVE' && !isMiningActive;

  return {
    totalMinedMusk: mining.baseMinedMusk + minedSinceSync,
    availableBalanceMusk: mining.availableBalanceMusk + minedSinceSync,
    liveEnergy,
    livePowerKw: isMiningActive ? ratedPowerKw : 0,
    ratedPowerKw,
    liveEnergyConsumedWh: (mining.baseEnergyConsumedWh ?? 0) + energyConsumedSinceSyncWh,
    isMiningActive,
    isEnergyPaused,
    elapsedSeconds: safeElapsedMs / 1000,
  };
}
