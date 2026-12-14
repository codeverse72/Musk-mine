export type TabId = 'home' | 'rockets' | 'fly' | 'sell' | 'withdraw';

export type MiningStatus = 'ACTIVE' | 'INACTIVE';

export type ConnectionStatus = 'connected' | 'connecting' | 'disconnected';

export type DepositVerificationStatus =
  | 'not_submitted'
  | 'pending_verification'
  | 'verified'
  | 'rejected';

export type SellingStatus = 'Completed' | 'Pending' | 'Failed';

export type WithdrawalStatus =
  | 'Pending'
  | 'Under Review'
  | 'Approved'
  | 'Processing'
  | 'Completed'
  | 'Rejected';

export type RocketPaymentMethod = 'usdt' | 'usd_wallet';

export type RocketPurchaseStatus = 'Pending' | 'Confirmed' | 'Failed' | 'Refunded';

export interface UserProfile {
  id: string;
  telegramId: number | null;
  username: string;
  displayName: string;
  avatarUrl?: string;
  level: number;
  joinedAt: string;
  isTelegramEnvironment: boolean;
}

export interface RocketConfig {
  id: string;
  displayOrder: number;
  level: number;
  name: string;
  tierLabel: string;
  priceUsd: number;
  currency: 'USD';
  multiplier: number;
  powerOutputKw: number;
  powerOutputWatts: number;
  miningRatePerMinute: number;
  miningRatePerHour: number;
  energyConsumptionPerHour: number;
  requiredLevel: number;
  imagePath?: string;
  svgVariant?: 'starship_explorer' | 'mars_pioneer';
  description: string;
}

export interface RocketPaymentNetwork {
  id: string;
  label: string;
  tokenContract: string;
  treasuryAddress: string;
  memoNote?: string;
}

export interface RocketPaymentConfig {
  usdWalletEnabled: boolean;
  usdtEnabled: boolean;
  supportedNetworks: RocketPaymentNetwork[];
}

export interface RocketPurchaseRecord {
  id: string;
  idempotencyKey: string;
  rocketId: string;
  rocketName: string;
  amountUsd: number;
  currency: 'USD' | 'USDT';
  paymentMethod: RocketPaymentMethod;
  networkLabel?: string;
  txHash?: string;
  status: RocketPurchaseStatus;
  createdAt: string;
  confirmedAt?: string;
  note?: string;
}

export interface MiningState {
  baseMinedMusk: number;
  availableBalanceMusk: number;
  baseEnergyConsumedWh: number;
  lastSyncedAtMs: number;
  baseMiningRatePerMinute: number;
  basePowerKw: number;
  multiplier: number;
  powerOutputKw: number;
  miningRatePerMinute: number;
  miningRatePerHour: number;
  activeRocketId: string;
  ownedRocketIds: string[];
  status: MiningStatus;
}

export interface EnergyState {
  current: number;
  max: number;
  recoveryPerHour: number;
  recoveryPerMinute: number;
  consumptionPerHour: number;
  lastUpdatedAtMs: number;
}

export interface SellingConfig {
  rateMuskPerUnit: number;
  rateUsdPerUnit: number;
  minSellMusk: number;
  usdCreditBalance: number;
  sellingEnabled: boolean;
  rewardReserveUsd: number;
  projectedDailyEmissionMusk: number;
  projectedDailyEmissionUsd: number;
  reserveSupported: boolean;
  maxRedeemableUsd: number;
  reserveStatusMessage: string;
}

export interface SellingRecord {
  id: string;
  muskSold: number;
  usdCredited: number;
  createdAt: string;
  status: SellingStatus;
}

export interface DepositInfo {
  requiredAmountUsdt: number;
  refundCreditUsd: number;
  refundCredited: boolean;
  supportedNetworks: {
    id: string;
    label: string;
    depositAddress: string;
    memoNote?: string;
  }[];
  submittedTxHash: string | null;
  selectedNetworkId: string | null;
  verificationStatus: DepositVerificationStatus;
  verifiedAt?: string;
}

export interface ReferralInfo {
  verifiedCount: number;
  requiredCount: number;
  referralCode: string;
  referralLink: string;
}

export interface WithdrawalEligibility {
  isUnlocked: boolean;
  unlockedVia: 'deposit' | 'referrals' | null;
  minimumWithdrawalUsdt: number;
  availableWithdrawalUsdt: number;
  pendingWithdrawalUsdt: number;
  supportedNetworks: string[];
}

export interface WithdrawalRecord {
  id: string;
  amountUsdt: number;
  network: string;
  destinationAddress: string;
  status: WithdrawalStatus;
  createdAt: string;
  txReference?: string;
  note?: string;
}

export interface AppSettings {
  hapticsEnabled: boolean;
}
