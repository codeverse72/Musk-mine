import { D } from '../utils/decimal.js';

export const BASE_MINING_RATE = '30'; // MUSK per minute
export const BASE_POWER_KW = '1000000'; // 1,000,000 kW = 1 GW
export const MUSK_PER_USD = '10000'; // 100 MUSK = $0.01 => 10,000 MUSK = $1.00
export const MAX_ENERGY_KWH = '1000000'; // 1,000,000 kWh
export const ENERGY_REGENERATION_KWH_PER_HOUR = '1000'; // 1,000 kWh/hour
export const ENERGY_CONSUMPTION_FACTOR = '0.01'; // kWh/hr = Power(kW) * 0.01
export const VERIFICATION_DEPOSIT_USD = '2'; // $2 USDT
export const REQUIRED_VERIFIED_REFERRALS = 20;

export interface EconomySettings {
  version: number;
  baseMiningRate: string;
  basePowerKw: string;
  muskPerUsd: string;
  maxEnergyKwh: string;
  energyRegenerationKwhPerHour: string;
  energyConsumptionFactor: string;
  minimumTokenSaleMusk: string;
  minimumWithdrawalUsdt: string;
  withdrawalFeeUsdt: string;
  minimumDepositUsdt: string;
  verificationDepositUsd: string;
  requiredVerifiedReferrals: number;
  dailyTokenIssuanceLimit: string;
  maxOutstandingLiabilityUsd: string;
  perUserDailyMiningLimit: string;
  rewardReserveUsd: string;
  globalMiningPaused: boolean;
  emergencyWithdrawalPaused: boolean;
  rocketPurchasePaused: boolean;
  updatedByAdminId?: string | null;
  changeReason?: string | null;
  isCurrent: boolean;
  createdAt: Date;
}

export function createDefaultEconomySettings(): EconomySettings {
  return {
    version: 1,
    baseMiningRate: BASE_MINING_RATE,
    basePowerKw: BASE_POWER_KW,
    muskPerUsd: MUSK_PER_USD,
    maxEnergyKwh: MAX_ENERGY_KWH,
    energyRegenerationKwhPerHour: ENERGY_REGENERATION_KWH_PER_HOUR,
    energyConsumptionFactor: ENERGY_CONSUMPTION_FACTOR,
    minimumTokenSaleMusk: '100',
    minimumWithdrawalUsdt: '5',
    withdrawalFeeUsdt: '0',
    minimumDepositUsdt: '2',
    verificationDepositUsd: VERIFICATION_DEPOSIT_USD,
    requiredVerifiedReferrals: REQUIRED_VERIFIED_REFERRALS,
    dailyTokenIssuanceLimit: '100000000',
    maxOutstandingLiabilityUsd: '100000',
    perUserDailyMiningLimit: '10000000',
    rewardReserveUsd: '10000',
    globalMiningPaused: false,
    emergencyWithdrawalPaused: false,
    rocketPurchasePaused: false,
    updatedByAdminId: null,
    changeReason: 'Initial launch economy parameters',
    isCurrent: true,
    createdAt: new Date(),
  };
}

/** Converts virtual power in kW to W, kW, MW, GW and picks the most readable unit. */
export function formatVirtualPowerDisplay(powerKwInput: string): {
  watts: string;
  kw: string;
  mw: string;
  gw: string;
  display: string;
} {
  const kw = D(powerKwInput);
  const watts = kw.mul(1000);
  const mw = kw.div(1000);
  const gw = kw.div(1_000_000);

  let display: string;
  if (gw.gte(1)) {
    display = `${gw.toDecimalPlaces(2).toString()} GW`;
  } else if (mw.gte(1)) {
    display = `${mw.toDecimalPlaces(2).toString()} MW`;
  } else if (kw.gte(1)) {
    display = `${kw.toDecimalPlaces(2).toString()} kW`;
  } else {
    display = `${watts.toDecimalPlaces(2).toString()} W`;
  }

  return {
    watts: watts.toString(),
    kw: kw.toString(),
    mw: mw.toString(),
    gw: gw.toString(),
    display,
  };
}

/** Converts energy in kWh to Wh, kWh, MWh, GWh and picks the most readable unit. */
export function formatEnergyDisplay(energyKwhInput: string): {
  wh: string;
  kwh: string;
  mwh: string;
  gwh: string;
  display: string;
} {
  const kwh = D(energyKwhInput);
  const wh = kwh.mul(1000);
  const mwh = kwh.div(1000);
  const gwh = kwh.div(1_000_000);

  let display: string;
  if (gwh.gte(1)) {
    display = `${gwh.toDecimalPlaces(2).toString()} GWh`;
  } else if (mwh.gte(1)) {
    display = `${mwh.toDecimalPlaces(2).toString()} MWh`;
  } else if (kwh.gte(1)) {
    display = `${kwh.toDecimalPlaces(2).toString()} kWh`;
  } else {
    display = `${wh.toDecimalPlaces(2).toString()} Wh`;
  }

  return {
    wh: wh.toString(),
    kwh: kwh.toString(),
    mwh: mwh.toString(),
    gwh: gwh.toString(),
    display,
  };
}
