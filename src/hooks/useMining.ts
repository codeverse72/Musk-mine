import { useEffect, useState } from 'react';
import { BASE_VIRTUAL_POWER_KW } from '../config/constants';
import { computeLiveMiningSnapshot, LiveMiningSnapshot } from '../services/mining';
import { EnergyState, MiningState } from '../types';

export function useMining(mining: MiningState | null, energy: EnergyState | null): LiveMiningSnapshot {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setNowMs(Date.now());
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 100);
    return () => window.clearInterval(interval);
  }, [
    mining?.lastSyncedAtMs,
    mining?.status,
    mining?.multiplier,
    mining?.powerOutputKw,
    mining?.miningRatePerMinute,
    mining?.miningRatePerHour,
    energy?.lastUpdatedAtMs,
    energy?.recoveryPerHour,
    energy?.consumptionPerHour,
  ]);

  if (!mining || !energy) {
    return {
      totalMinedMusk: 0,
      availableBalanceMusk: 0,
      liveEnergy: 0,
      livePowerKw: 0,
      ratedPowerKw: BASE_VIRTUAL_POWER_KW,
      liveEnergyConsumedWh: 0,
      isMiningActive: false,
      isEnergyPaused: false,
      elapsedSeconds: 0,
    };
  }

  return computeLiveMiningSnapshot(mining, energy, nowMs);
}
