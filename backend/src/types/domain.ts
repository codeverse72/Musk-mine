export type AccountStatus = 'ACTIVE' | 'BLOCKED' | 'SUSPENDED' | 'UNDER_REVIEW';
export type MiningStatus = 'ACTIVE' | 'LOW_ENERGY' | 'PAUSED' | 'BLOCKED';
export type DepositStatus = 'PENDING' | 'SUBMITTED' | 'VERIFYING' | 'CONFIRMED' | 'REJECTED' | 'EXPIRED';
export type WithdrawalStatus =
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'REJECTED'
  | 'FAILED'
  | 'CANCELLED';
export type RocketPaymentMethod = 'usdt' | 'usd_wallet';
export type RocketPurchaseStatus = 'Pending' | 'Confirmed' | 'Failed' | 'Refunded';
export type ReferralStatus = 'PENDING' | 'VERIFIED' | 'REJECTED' | 'FRAUD_FLAGGED';
export type AdminRole = 'SUPER_ADMIN' | 'ADMIN' | 'SUPPORT' | 'FINANCE' | 'MODERATOR';

export type LedgerTransactionType =
  | 'MINING_REWARD'
  | 'TOKEN_SALE'
  | 'ROCKET_PURCHASE'
  | 'DEPOSIT'
  | 'VERIFICATION_CREDIT'
  | 'WITHDRAWAL_RESERVATION'
  | 'WITHDRAWAL_RELEASE'
  | 'WITHDRAWAL_PAYOUT'
  | 'ADMIN_CREDIT'
  | 'ADMIN_DEBIT'
  | 'REFUND'
  | 'ADJUSTMENT';

export type LedgerAsset = 'MUSK' | 'USD' | 'USDT';
export type LedgerDirection = 'CREDIT' | 'DEBIT';

export interface UserRecord {
  id: string;
  telegramId: number;
  username: string | null;
  firstName: string;
  lastName: string | null;
  photoUrl: string | null;
  level: number;
  accountStatus: AccountStatus;
  blockedReason: string | null;
  referralCode: string;
  referredByUserId: string | null;
  withdrawalUnlocked: boolean;
  withdrawalUnlockedVia: 'deposit' | 'referrals' | null;
  withdrawalUnlockedAt: Date | null;
  lastLoginAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserSessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: Date;
}

export interface UserRocketRecord {
  id: string;
  userId: string;
  rocketId: string;
  isActive: boolean;
  acquiredVia: 'STARTER' | 'PURCHASE' | 'ADMIN_GRANT';
  purchaseId: string | null;
  activatedAt: Date | null;
  createdAt: Date;
}

export interface MiningSessionRecord {
  userId: string;
  activeRocketId: string;
  miningStatus: MiningStatus;
  currentMiningRatePerMin: string;
  currentPowerKw: string;
  baseEnergyConsumedWh: string;
  miningStartedAt: Date;
  lastMiningSettlementAt: Date;
  updatedAt: Date;
}

export interface MiningSettlementRecord {
  id: string;
  userId: string;
  rocketId: string;
  periodStart: Date;
  periodEnd: Date;
  activeSeconds: string;
  miningRatePerMin: string;
  muskCredited: string;
  energyConsumedKwh: string;
  energyRegeneratedKwh: string;
  reason: string;
  createdAt: Date;
}

export interface EnergyAccountRecord {
  userId: string;
  energyAvailableKwh: string;
  energyCapacityKwh: string;
  regenerationPerHourKwh: string;
  consumptionPerHourKwh: string;
  lastSettledAt: Date;
  updatedAt: Date;
}

export interface TokenAccountRecord {
  userId: string;
  totalMinedMusk: string;
  availableMusk: string;
  soldMusk: string;
  pendingMusk: string;
  updatedAt: Date;
}

export interface UsdAccountRecord {
  userId: string;
  walletBalanceUsd: string;
  withdrawableBalanceUsd: string;
  reservedWithdrawalUsd: string;
  totalEarnedUsd: string;
  totalDepositedUsd: string;
  totalWithdrawnUsd: string;
  updatedAt: Date;
}

export interface FinancialLedgerRecord {
  id: string;
  userId: string;
  transactionType: LedgerTransactionType;
  asset: LedgerAsset;
  amount: string;
  direction: LedgerDirection;
  balanceBefore: string;
  balanceAfter: string;
  relatedOrderId: string | null;
  idempotencyKey: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

export interface WalletTransactionRecord {
  id: string;
  userId: string;
  kind: 'TOKEN_SALE' | 'ROCKET_PURCHASE' | 'DEPOSIT' | 'WITHDRAWAL' | 'VERIFICATION_CREDIT' | 'ADMIN_ADJUSTMENT';
  asset: LedgerAsset;
  amount: string;
  usdEquivalent: string;
  exchangeRateVersion: number | null;
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'CANCELLED' | 'REFUNDED';
  idempotencyKey: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

export interface RocketPurchaseDbRecord {
  id: string;
  userId: string;
  rocketId: string;
  rocketName: string;
  priceUsdt: string;
  currency: 'USD' | 'USDT';
  paymentMethod: RocketPaymentMethod;
  networkId: string | null;
  txHash: string | null;
  status: RocketPurchaseStatus;
  idempotencyKey: string;
  note: string | null;
  confirmedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DepositDbRecord {
  id: string;
  userId: string;
  purpose: 'VERIFICATION' | 'WALLET_TOPUP';
  networkId: string;
  tokenContract: string;
  receivingWallet: string;
  expectedAmountUsdt: string;
  actualAmountUsdt: string | null;
  txHash: string | null;
  senderAddress: string | null;
  confirmations: number;
  status: DepositStatus;
  rejectionReason: string | null;
  verifiedAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface WithdrawalDbRecord {
  id: string;
  userId: string;
  amountUsdt: string;
  feeUsdt: string;
  netAmountUsdt: string;
  network: string;
  destinationAddress: string;
  status: WithdrawalStatus;
  idempotencyKey: string | null;
  txReference: string | null;
  note: string | null;
  reviewedByAdminId: string | null;
  reviewedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReferralDbRecord {
  id: string;
  referrerUserId: string;
  referredUserId: string;
  referredTelegramId: number;
  referralCodeUsed: string;
  status: ReferralStatus;
  rejectionReason: string | null;
  verifiedAt: Date | null;
  createdAt: Date;
}

export interface VerificationDbRecord {
  id: string;
  userId: string;
  unlockedVia: 'deposit' | 'referrals';
  depositId: string | null;
  verificationCreditAwarded: boolean;
  creditAmountUsd: string;
  unlockedAt: Date;
}

export interface AdminUserRecord {
  id: string;
  email: string;
  passwordHash: string;
  role: AdminRole;
  totpSecret: string | null;
  totpEnabled: boolean;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminSessionRecord {
  id: string;
  adminId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  ipAddress: string | null;
  createdAt: Date;
}

export interface AdminAuditLogRecord {
  id: string;
  adminId: string;
  adminEmail: string;
  adminRole: AdminRole;
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

export interface SystemEventRecord {
  id: string;
  eventType: string;
  severity: 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL';
  message: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
}
