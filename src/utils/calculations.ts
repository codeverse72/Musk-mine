import { SELL_RATE_MUSK_UNIT, SELL_RATE_USD_UNIT } from '../config/constants';

export function calculateSellUsdEstimate(
  muskAmount: number,
  rateMuskPerUnit = SELL_RATE_MUSK_UNIT,
  rateUsdPerUnit = SELL_RATE_USD_UNIT,
): number {
  if (!Number.isFinite(muskAmount) || muskAmount <= 0 || rateMuskPerUnit <= 0) {
    return 0;
  }
  return (muskAmount / rateMuskPerUnit) * rateUsdPerUnit;
}

export function calculateEnergyPercentage(current: number, max: number): number {
  if (!Number.isFinite(current) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((current / max) * 100)));
}

export function calculateReferralProgress(verifiedCount: number, requiredCount: number): number {
  if (requiredCount <= 0) return 100;
  return Math.max(0, Math.min(100, (verifiedCount / requiredCount) * 100));
}
