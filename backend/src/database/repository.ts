import { EconomySettings } from '../config/economy.js';
import { RocketDefinition } from '../config/rockets.js';
import {
  AdminAuditLogRecord,
  AdminSessionRecord,
  AdminUserRecord,
  DepositDbRecord,
  EnergyAccountRecord,
  FinancialLedgerRecord,
  MiningSessionRecord,
  MiningSettlementRecord,
  ReferralDbRecord,
  RocketPurchaseDbRecord,
  SystemEventRecord,
  TokenAccountRecord,
  UsdAccountRecord,
  UserRecord,
  UserRocketRecord,
  UserSessionRecord,
  VerificationDbRecord,
  WalletTransactionRecord,
  WithdrawalDbRecord,
} from '../types/domain.js';

export interface IdempotencyRecord {
  scope: string;
  key: string;
  requestHash: string;
  responseStatus: number | null;
  responseBody: unknown;
  createdAt: Date;
}

export interface TxContext {
  now(): Promise<Date>;

  // Users & Sessions
  findUserById(id: string, forUpdate?: boolean): Promise<UserRecord | null>;
  findUserByTelegramId(telegramId: number, forUpdate?: boolean): Promise<UserRecord | null>;
  findUserByReferralCode(code: string): Promise<UserRecord | null>;
  createUser(input: Omit<UserRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<UserRecord>;
  updateUser(id: string, patch: Partial<UserRecord>): Promise<UserRecord>;
  listUsers(options: { search?: string; status?: string; limit: number; offset: number }): Promise<{ items: UserRecord[]; total: number }>;

  createUserSession(input: Omit<UserSessionRecord, 'id' | 'createdAt'>): Promise<UserSessionRecord>;
  findUserSessionByTokenHash(tokenHash: string): Promise<UserSessionRecord | null>;
  revokeUserSession(tokenHash: string): Promise<void>;

  // Economy & Rockets
  getCurrentEconomy(forUpdate?: boolean): Promise<EconomySettings>;
  insertEconomyVersion(input: EconomySettings): Promise<EconomySettings>;
  listRockets(): Promise<RocketDefinition[]>;
  getRocketById(id: string): Promise<RocketDefinition | null>;
  listUserRockets(userId: string): Promise<UserRocketRecord[]>;
  upsertUserRocket(input: {
    userId: string;
    rocketId: string;
    isActive: boolean;
    acquiredVia: 'STARTER' | 'PURCHASE' | 'ADMIN_GRANT';
    purchaseId: string | null;
    activatedAt: Date | null;
  }): Promise<UserRocketRecord>;
  deactivateAllUserRockets(userId: string): Promise<void>;

  // Mining & Energy
  getMiningSession(userId: string, forUpdate?: boolean): Promise<MiningSessionRecord | null>;
  upsertMiningSession(record: MiningSessionRecord): Promise<MiningSessionRecord>;
  insertMiningSettlement(input: Omit<MiningSettlementRecord, 'id' | 'createdAt'>): Promise<MiningSettlementRecord>;
  getTodayGlobalMinedMusk(now: Date): Promise<string>;
  getTodayUserMinedMusk(userId: string, now: Date): Promise<string>;

  getEnergyAccount(userId: string, forUpdate?: boolean): Promise<EnergyAccountRecord | null>;
  upsertEnergyAccount(record: EnergyAccountRecord): Promise<EnergyAccountRecord>;

  // Token & USD Accounts + Ledger
  getTokenAccount(userId: string, forUpdate?: boolean): Promise<TokenAccountRecord | null>;
  upsertTokenAccount(record: TokenAccountRecord): Promise<TokenAccountRecord>;
  getTotalOutstandingMusk(): Promise<string>;

  getUsdAccount(userId: string, forUpdate?: boolean): Promise<UsdAccountRecord | null>;
  upsertUsdAccount(record: UsdAccountRecord): Promise<UsdAccountRecord>;

  appendLedger(input: Omit<FinancialLedgerRecord, 'id' | 'createdAt'>): Promise<FinancialLedgerRecord>;
  listLedgerEntries(options: { userId?: string; transactionType?: string; limit: number; offset: number }): Promise<{ items: FinancialLedgerRecord[]; total: number }>;

  insertWalletTransaction(input: Omit<WalletTransactionRecord, 'id' | 'createdAt'>): Promise<WalletTransactionRecord>;
  listWalletTransactions(userId: string, limit: number, offset: number): Promise<WalletTransactionRecord[]>;

  // Rocket Purchases
  findRocketPurchaseByIdempotency(userId: string, idempotencyKey: string): Promise<RocketPurchaseDbRecord | null>;
  findRocketPurchaseByTxHash(networkId: string, txHash: string): Promise<RocketPurchaseDbRecord | null>;
  insertRocketPurchase(input: Omit<RocketPurchaseDbRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<RocketPurchaseDbRecord>;
  updateRocketPurchase(id: string, patch: Partial<RocketPurchaseDbRecord>): Promise<RocketPurchaseDbRecord>;
  listRocketPurchases(userId: string): Promise<RocketPurchaseDbRecord[]>;

  // Deposits & Verification
  findDepositById(id: string, forUpdate?: boolean): Promise<DepositDbRecord | null>;
  findDepositByTxHash(networkId: string, txHash: string): Promise<DepositDbRecord | null>;
  insertDeposit(input: Omit<DepositDbRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<DepositDbRecord>;
  updateDeposit(id: string, patch: Partial<DepositDbRecord>): Promise<DepositDbRecord>;
  listDeposits(options: { userId?: string; status?: string; limit: number; offset: number }): Promise<{ items: DepositDbRecord[]; total: number }>;
  getVerificationRecord(userId: string): Promise<VerificationDbRecord | null>;
  insertVerificationRecord(input: Omit<VerificationDbRecord, 'id'>): Promise<VerificationDbRecord>;

  // Withdrawals
  findWithdrawalById(id: string, forUpdate?: boolean): Promise<WithdrawalDbRecord | null>;
  findWithdrawalByIdempotency(userId: string, idempotencyKey: string): Promise<WithdrawalDbRecord | null>;
  insertWithdrawal(input: Omit<WithdrawalDbRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<WithdrawalDbRecord>;
  updateWithdrawal(id: string, patch: Partial<WithdrawalDbRecord>): Promise<WithdrawalDbRecord>;
  listWithdrawals(options: { userId?: string; status?: string; limit: number; offset: number }): Promise<{ items: WithdrawalDbRecord[]; total: number }>;

  // Referrals
  findReferralByReferredUser(referredUserId: string): Promise<ReferralDbRecord | null>;
  findReferralByReferredTelegramId(telegramId: number): Promise<ReferralDbRecord | null>;
  insertReferral(input: Omit<ReferralDbRecord, 'id' | 'createdAt'>): Promise<ReferralDbRecord>;
  updateReferral(id: string, patch: Partial<ReferralDbRecord>): Promise<ReferralDbRecord>;
  listReferralsByReferrer(referrerUserId: string): Promise<ReferralDbRecord[]>;
  insertReferralEvent(referralId: string, eventType: string, metadata?: Record<string, unknown>): Promise<void>;

  // Idempotency
  getIdempotencyKey(scope: string, key: string): Promise<IdempotencyRecord | null>;
  saveIdempotencyKey(record: Omit<IdempotencyRecord, 'createdAt'>): Promise<void>;

  // Admin & Audit
  findAdminById(id: string): Promise<AdminUserRecord | null>;
  findAdminByEmail(email: string): Promise<AdminUserRecord | null>;
  countAdmins(): Promise<number>;
  createAdminUser(input: Omit<AdminUserRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<AdminUserRecord>;
  updateAdminUser(id: string, patch: Partial<AdminUserRecord>): Promise<AdminUserRecord>;
  createAdminSession(input: Omit<AdminSessionRecord, 'id' | 'createdAt'>): Promise<AdminSessionRecord>;
  findAdminSessionByTokenHash(tokenHash: string): Promise<AdminSessionRecord | null>;
  revokeAdminSession(tokenHash: string): Promise<void>;
  insertAdminAuditLog(input: Omit<AdminAuditLogRecord, 'id' | 'createdAt'>): Promise<AdminAuditLogRecord>;
  listAdminAuditLogs(limit: number, offset: number): Promise<{ items: AdminAuditLogRecord[]; total: number }>;
  insertSystemEvent(input: Omit<SystemEventRecord, 'id' | 'createdAt'>): Promise<SystemEventRecord>;

  // Analytics
  getDashboardMetrics(now: Date): Promise<{
    totalUsers: number;
    activeUsers: number;
    blockedUsers: number;
    dailyActiveUsers: number;
    totalMuskMined: string;
    totalMuskSold: string;
    totalUsdCredited: string;
    totalDeposits: number;
    totalVerifiedDeposits: number;
    totalWithdrawals: number;
    pendingWithdrawals: number;
    totalRocketPurchases: number;
    activeRocketDistribution: Record<string, number>;
    totalReferralCount: number;
    outstandingTokenLiabilityUsd: string;
  }>;
}

export interface Repository {
  readonly kind: 'postgres' | 'memory';
  withTransaction<T>(fn: (tx: TxContext) => Promise<T>): Promise<T>;
  read<T>(fn: (tx: TxContext) => Promise<T>): Promise<T>;
}
