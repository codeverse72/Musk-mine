import { randomUUID } from 'node:crypto';
import { createDefaultEconomySettings, EconomySettings } from '../config/economy.js';
import { DEFAULT_ROCKETS, RocketDefinition } from '../config/rockets.js';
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
import { D } from '../utils/decimal.js';
import { IdempotencyRecord, Repository, TxContext } from './repository.js';

interface MemoryState {
  users: Map<string, UserRecord>;
  userSessions: Map<string, UserSessionRecord>;
  rockets: Map<string, RocketDefinition>;
  userRockets: UserRocketRecord[];
  miningSessions: Map<string, MiningSessionRecord>;
  miningSettlements: MiningSettlementRecord[];
  energyAccounts: Map<string, EnergyAccountRecord>;
  tokenAccounts: Map<string, TokenAccountRecord>;
  usdAccounts: Map<string, UsdAccountRecord>;
  walletTransactions: WalletTransactionRecord[];
  financialLedger: FinancialLedgerRecord[];
  rocketPurchases: RocketPurchaseDbRecord[];
  deposits: DepositDbRecord[];
  withdrawals: WithdrawalDbRecord[];
  referrals: ReferralDbRecord[];
  referralEvents: Array<{ id: string; referralId: string; eventType: string; metadata: Record<string, unknown>; createdAt: Date }>;
  verificationRecords: Map<string, VerificationDbRecord>;
  economyVersions: EconomySettings[];
  adminUsers: Map<string, AdminUserRecord>;
  adminSessions: Map<string, AdminSessionRecord>;
  adminAuditLogs: AdminAuditLogRecord[];
  idempotencyKeys: Map<string, IdempotencyRecord>;
  systemEvents: SystemEventRecord[];
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

export class MemoryRepository implements Repository {
  public readonly kind = 'memory' as const;
  private state: MemoryState;
  private writeQueue: Promise<void> = Promise.resolve();
  private clockOverride: (() => Date) | null = null;

  constructor(options?: { now?: () => Date }) {
    this.clockOverride = options?.now ?? null;
    this.state = this.createInitialState();
  }

  public setClock(nowFn: (() => Date) | null): void {
    this.clockOverride = nowFn;
  }

  private createInitialState(): MemoryState {
    const rockets = new Map<string, RocketDefinition>();
    for (const r of DEFAULT_ROCKETS) {
      rockets.set(r.id, clone(r));
    }
    return {
      users: new Map(),
      userSessions: new Map(),
      rockets,
      userRockets: [],
      miningSessions: new Map(),
      miningSettlements: [],
      energyAccounts: new Map(),
      tokenAccounts: new Map(),
      usdAccounts: new Map(),
      walletTransactions: [],
      financialLedger: [],
      rocketPurchases: [],
      deposits: [],
      withdrawals: [],
      referrals: [],
      referralEvents: [],
      verificationRecords: new Map(),
      economyVersions: [createDefaultEconomySettings()],
      adminUsers: new Map(),
      adminSessions: new Map(),
      adminAuditLogs: [],
      idempotencyKeys: new Map(),
      systemEvents: [],
    };
  }

  public async withTransaction<T>(fn: (tx: TxContext) => Promise<T>): Promise<T> {
    const prev = this.writeQueue;
    let release!: () => void;
    this.writeQueue = new Promise<void>((res) => {
      release = res;
    });
    await prev;
    const snapshot = clone(this.state);
    try {
      const result = await fn(this.createTx());
      return result;
    } catch (err) {
      this.state = snapshot;
      throw err;
    } finally {
      release();
    }
  }

  public async read<T>(fn: (tx: TxContext) => Promise<T>): Promise<T> {
    return fn(this.createTx());
  }

  private createTx(): TxContext {
    const state = this.state;
    const getNow = () => (this.clockOverride ? this.clockOverride() : new Date());

    return {
      now: async () => getNow(),

      findUserById: async (id) => {
        const u = state.users.get(id);
        return u ? clone(u) : null;
      },

      findUserByTelegramId: async (telegramId) => {
        for (const u of state.users.values()) {
          if (u.telegramId === telegramId) return clone(u);
        }
        return null;
      },

      findUserByReferralCode: async (code) => {
        const upper = code.trim().toUpperCase();
        for (const u of state.users.values()) {
          if (u.referralCode.toUpperCase() === upper) return clone(u);
        }
        return null;
      },

      createUser: async (input) => {
        for (const u of state.users.values()) {
          if (u.telegramId === input.telegramId) {
            throw new Error(`Duplicate telegram_id ${input.telegramId}`);
          }
          if (u.referralCode === input.referralCode) {
            throw new Error(`Duplicate referral_code ${input.referralCode}`);
          }
        }
        const now = getNow();
        const record: UserRecord = {
          ...clone(input),
          id: randomUUID(),
          createdAt: now,
          updatedAt: now,
        };
        state.users.set(record.id, clone(record));
        return record;
      },

      updateUser: async (id, patch) => {
        const existing = state.users.get(id);
        if (!existing) throw new Error(`User ${id} not found`);
        const updated: UserRecord = {
          ...existing,
          ...clone(patch),
          id: existing.id,
          updatedAt: getNow(),
        };
        state.users.set(id, clone(updated));
        return updated;
      },

      listUsers: async ({ search, status, limit, offset }) => {
        let items = Array.from(state.users.values());
        if (status) {
          items = items.filter((u) => u.accountStatus === status);
        }
        if (search) {
          const q = search.toLowerCase();
          items = items.filter(
            (u) =>
              u.id.toLowerCase().includes(q) ||
              String(u.telegramId).includes(q) ||
              (u.username?.toLowerCase().includes(q) ?? false) ||
              u.firstName.toLowerCase().includes(q),
          );
        }
        items.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return {
          total: items.length,
          items: items.slice(offset, offset + limit).map(clone),
        };
      },

      createUserSession: async (input) => {
        const rec: UserSessionRecord = {
          ...clone(input),
          id: randomUUID(),
          createdAt: getNow(),
        };
        state.userSessions.set(rec.tokenHash, clone(rec));
        return rec;
      },

      findUserSessionByTokenHash: async (tokenHash) => {
        const s = state.userSessions.get(tokenHash);
        return s ? clone(s) : null;
      },

      revokeUserSession: async (tokenHash) => {
        const s = state.userSessions.get(tokenHash);
        if (s && !s.revokedAt) {
          s.revokedAt = getNow();
        }
      },

      getCurrentEconomy: async () => {
        const current = state.economyVersions.find((e) => e.isCurrent) ?? state.economyVersions[state.economyVersions.length - 1];
        return clone(current);
      },

      insertEconomyVersion: async (input) => {
        for (const e of state.economyVersions) e.isCurrent = false;
        const next = clone(input);
        state.economyVersions.push(next);
        return clone(next);
      },

      listRockets: async () => {
        return Array.from(state.rockets.values())
          .filter((r) => r.isActive)
          .sort((a, b) => a.displayOrder - b.displayOrder)
          .map(clone);
      },

      getRocketById: async (id) => {
        const r = state.rockets.get(id);
        return r ? clone(r) : null;
      },

      listUserRockets: async (userId) => {
        return state.userRockets.filter((r) => r.userId === userId).map(clone);
      },

      upsertUserRocket: async (input) => {
        const existing = state.userRockets.find(
          (r) => r.userId === input.userId && r.rocketId === input.rocketId,
        );
        if (existing) {
          existing.isActive = input.isActive;
          existing.activatedAt = input.activatedAt;
          if (input.purchaseId) existing.purchaseId = input.purchaseId;
          return clone(existing);
        }
        const rec: UserRocketRecord = {
          id: randomUUID(),
          userId: input.userId,
          rocketId: input.rocketId,
          isActive: input.isActive,
          acquiredVia: input.acquiredVia,
          purchaseId: input.purchaseId,
          activatedAt: input.activatedAt,
          createdAt: getNow(),
        };
        state.userRockets.push(rec);
        return clone(rec);
      },

      deactivateAllUserRockets: async (userId) => {
        for (const r of state.userRockets) {
          if (r.userId === userId) r.isActive = false;
        }
      },

      getMiningSession: async (userId) => {
        const s = state.miningSessions.get(userId);
        return s ? clone(s) : null;
      },

      upsertMiningSession: async (record) => {
        const saved = clone(record);
        state.miningSessions.set(record.userId, saved);
        return clone(saved);
      },

      insertMiningSettlement: async (input) => {
        const rec: MiningSettlementRecord = {
          ...clone(input),
          id: randomUUID(),
          createdAt: getNow(),
        };
        state.miningSettlements.push(rec);
        return clone(rec);
      },

      getTodayGlobalMinedMusk: async (now) => {
        const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
        let total = D(0);
        for (const s of state.miningSettlements) {
          if (s.createdAt >= start) {
            total = total.plus(s.muskCredited);
          }
        }
        return total.toString();
      },

      getTodayUserMinedMusk: async (userId, now) => {
        const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
        let total = D(0);
        for (const s of state.miningSettlements) {
          if (s.userId === userId && s.createdAt >= start) {
            total = total.plus(s.muskCredited);
          }
        }
        return total.toString();
      },

      getEnergyAccount: async (userId) => {
        const e = state.energyAccounts.get(userId);
        return e ? clone(e) : null;
      },

      upsertEnergyAccount: async (record) => {
        const saved = clone(record);
        state.energyAccounts.set(record.userId, saved);
        return clone(saved);
      },

      getTokenAccount: async (userId) => {
        const t = state.tokenAccounts.get(userId);
        return t ? clone(t) : null;
      },

      upsertTokenAccount: async (record) => {
        const saved = clone(record);
        state.tokenAccounts.set(record.userId, saved);
        return clone(saved);
      },

      getTotalOutstandingMusk: async () => {
        let total = D(0);
        for (const t of state.tokenAccounts.values()) {
          total = total.plus(t.availableMusk).plus(t.pendingMusk);
        }
        return total.toString();
      },

      getUsdAccount: async (userId) => {
        const u = state.usdAccounts.get(userId);
        return u ? clone(u) : null;
      },

      upsertUsdAccount: async (record) => {
        const saved = clone(record);
        state.usdAccounts.set(record.userId, saved);
        return clone(saved);
      },

      appendLedger: async (input) => {
        if (D(input.amount).lte(0)) {
          throw new Error('Ledger amount must be strictly positive');
        }
        if (input.idempotencyKey) {
          const dup = state.financialLedger.find(
            (e) =>
              e.userId === input.userId &&
              e.transactionType === input.transactionType &&
              e.asset === input.asset &&
              e.idempotencyKey === input.idempotencyKey,
          );
          if (dup) throw new Error(`Duplicate ledger idempotency key ${input.idempotencyKey}`);
        }
        const rec: FinancialLedgerRecord = {
          ...clone(input),
          id: randomUUID(),
          createdAt: getNow(),
        };
        state.financialLedger.push(rec);
        return clone(rec);
      },

      listLedgerEntries: async ({ userId, transactionType, limit, offset }) => {
        let items = [...state.financialLedger];
        if (userId) items = items.filter((e) => e.userId === userId);
        if (transactionType) items = items.filter((e) => e.transactionType === transactionType);
        items.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return {
          total: items.length,
          items: items.slice(offset, offset + limit).map(clone),
        };
      },

      insertWalletTransaction: async (input) => {
        const rec: WalletTransactionRecord = {
          ...clone(input),
          id: randomUUID(),
          createdAt: getNow(),
        };
        state.walletTransactions.push(rec);
        return clone(rec);
      },

      listWalletTransactions: async (userId, limit, offset) => {
        const items = state.walletTransactions
          .filter((w) => w.userId === userId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return items.slice(offset, offset + limit).map(clone);
      },

      findRocketPurchaseByIdempotency: async (userId, idempotencyKey) => {
        const p = state.rocketPurchases.find(
          (r) => r.userId === userId && r.idempotencyKey === idempotencyKey,
        );
        return p ? clone(p) : null;
      },

      findRocketPurchaseByTxHash: async (networkId, txHash) => {
        const p = state.rocketPurchases.find(
          (r) => r.networkId === networkId && r.txHash?.toLowerCase() === txHash.toLowerCase(),
        );
        return p ? clone(p) : null;
      },

      insertRocketPurchase: async (input) => {
        const now = getNow();
        const rec: RocketPurchaseDbRecord = {
          ...clone(input),
          id: randomUUID(),
          createdAt: now,
          updatedAt: now,
        };
        state.rocketPurchases.push(rec);
        return clone(rec);
      },

      updateRocketPurchase: async (id, patch) => {
        const idx = state.rocketPurchases.findIndex((r) => r.id === id);
        if (idx === -1) throw new Error(`Rocket purchase ${id} not found`);
        const updated = {
          ...state.rocketPurchases[idx],
          ...clone(patch),
          id,
          updatedAt: getNow(),
        };
        state.rocketPurchases[idx] = updated;
        return clone(updated);
      },

      listRocketPurchases: async (userId) => {
        return state.rocketPurchases
          .filter((r) => r.userId === userId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map(clone);
      },

      findDepositById: async (id) => {
        const d = state.deposits.find((x) => x.id === id);
        return d ? clone(d) : null;
      },

      findDepositByTxHash: async (networkId, txHash) => {
        const d = state.deposits.find(
          (x) => x.networkId === networkId && x.txHash?.toLowerCase() === txHash.toLowerCase(),
        );
        return d ? clone(d) : null;
      },

      insertDeposit: async (input) => {
        const now = getNow();
        const rec: DepositDbRecord = {
          ...clone(input),
          id: randomUUID(),
          createdAt: now,
          updatedAt: now,
        };
        state.deposits.push(rec);
        return clone(rec);
      },

      updateDeposit: async (id, patch) => {
        const idx = state.deposits.findIndex((x) => x.id === id);
        if (idx === -1) throw new Error(`Deposit ${id} not found`);
        const updated = { ...state.deposits[idx], ...clone(patch), id, updatedAt: getNow() };
        state.deposits[idx] = updated;
        return clone(updated);
      },

      listDeposits: async ({ userId, status, limit, offset }) => {
        let items = [...state.deposits];
        if (userId) items = items.filter((d) => d.userId === userId);
        if (status) items = items.filter((d) => d.status === status);
        items.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return {
          total: items.length,
          items: items.slice(offset, offset + limit).map(clone),
        };
      },

      getVerificationRecord: async (userId) => {
        const v = state.verificationRecords.get(userId);
        return v ? clone(v) : null;
      },

      insertVerificationRecord: async (input) => {
        if (state.verificationRecords.has(input.userId)) {
          throw new Error(`Verification record already exists for user ${input.userId}`);
        }
        const rec: VerificationDbRecord = {
          ...clone(input),
          id: randomUUID(),
        };
        state.verificationRecords.set(input.userId, rec);
        return clone(rec);
      },

      findWithdrawalById: async (id) => {
        const w = state.withdrawals.find((x) => x.id === id);
        return w ? clone(w) : null;
      },

      findWithdrawalByIdempotency: async (userId, idempotencyKey) => {
        const w = state.withdrawals.find(
          (x) => x.userId === userId && x.idempotencyKey === idempotencyKey,
        );
        return w ? clone(w) : null;
      },

      insertWithdrawal: async (input) => {
        const now = getNow();
        const rec: WithdrawalDbRecord = {
          ...clone(input),
          id: randomUUID(),
          createdAt: now,
          updatedAt: now,
        };
        state.withdrawals.push(rec);
        return clone(rec);
      },

      updateWithdrawal: async (id, patch) => {
        const idx = state.withdrawals.findIndex((x) => x.id === id);
        if (idx === -1) throw new Error(`Withdrawal ${id} not found`);
        const updated = { ...state.withdrawals[idx], ...clone(patch), id, updatedAt: getNow() };
        state.withdrawals[idx] = updated;
        return clone(updated);
      },

      listWithdrawals: async ({ userId, status, limit, offset }) => {
        let items = [...state.withdrawals];
        if (userId) items = items.filter((w) => w.userId === userId);
        if (status) items = items.filter((w) => w.status === status);
        items.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return {
          total: items.length,
          items: items.slice(offset, offset + limit).map(clone),
        };
      },

      findReferralByReferredUser: async (referredUserId) => {
        const r = state.referrals.find((x) => x.referredUserId === referredUserId);
        return r ? clone(r) : null;
      },

      findReferralByReferredTelegramId: async (telegramId) => {
        const r = state.referrals.find((x) => x.referredTelegramId === telegramId);
        return r ? clone(r) : null;
      },

      insertReferral: async (input) => {
        if (input.referrerUserId === input.referredUserId) {
          throw new Error('Self-referral is forbidden');
        }
        const rec: ReferralDbRecord = {
          ...clone(input),
          id: randomUUID(),
          createdAt: getNow(),
        };
        state.referrals.push(rec);
        return clone(rec);
      },

      updateReferral: async (id, patch) => {
        const idx = state.referrals.findIndex((x) => x.id === id);
        if (idx === -1) throw new Error(`Referral ${id} not found`);
        const updated = { ...state.referrals[idx], ...clone(patch), id };
        state.referrals[idx] = updated;
        return clone(updated);
      },

      listReferralsByReferrer: async (referrerUserId) => {
        return state.referrals
          .filter((x) => x.referrerUserId === referrerUserId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map(clone);
      },

      insertReferralEvent: async (referralId, eventType, metadata = {}) => {
        state.referralEvents.push({
          id: randomUUID(),
          referralId,
          eventType,
          metadata: clone(metadata),
          createdAt: getNow(),
        });
      },

      getIdempotencyKey: async (scope, key) => {
        const k = state.idempotencyKeys.get(`${scope}:${key}`);
        return k ? clone(k) : null;
      },

      saveIdempotencyKey: async (record) => {
        state.idempotencyKeys.set(`${record.scope}:${record.key}`, {
          ...clone(record),
          createdAt: getNow(),
        });
      },

      findAdminById: async (id) => {
        const a = state.adminUsers.get(id);
        return a ? clone(a) : null;
      },

      findAdminByEmail: async (email) => {
        const norm = email.trim().toLowerCase();
        for (const a of state.adminUsers.values()) {
          if (a.email.toLowerCase() === norm) return clone(a);
        }
        return null;
      },

      countAdmins: async () => state.adminUsers.size,

      createAdminUser: async (input) => {
        const now = getNow();
        const rec: AdminUserRecord = {
          ...clone(input),
          email: input.email.trim().toLowerCase(),
          id: randomUUID(),
          createdAt: now,
          updatedAt: now,
        };
        state.adminUsers.set(rec.id, clone(rec));
        return rec;
      },

      updateAdminUser: async (id, patch) => {
        const existing = state.adminUsers.get(id);
        if (!existing) throw new Error(`Admin ${id} not found`);
        const updated = { ...existing, ...clone(patch), id, updatedAt: getNow() };
        state.adminUsers.set(id, clone(updated));
        return updated;
      },

      createAdminSession: async (input) => {
        const rec: AdminSessionRecord = {
          ...clone(input),
          id: randomUUID(),
          createdAt: getNow(),
        };
        state.adminSessions.set(rec.tokenHash, clone(rec));
        return rec;
      },

      findAdminSessionByTokenHash: async (tokenHash) => {
        const s = state.adminSessions.get(tokenHash);
        return s ? clone(s) : null;
      },

      revokeAdminSession: async (tokenHash) => {
        const s = state.adminSessions.get(tokenHash);
        if (s && !s.revokedAt) s.revokedAt = getNow();
      },

      insertAdminAuditLog: async (input) => {
        const rec: AdminAuditLogRecord = {
          ...clone(input),
          id: randomUUID(),
          createdAt: getNow(),
        };
        state.adminAuditLogs.push(rec);
        return clone(rec);
      },

      listAdminAuditLogs: async (limit, offset) => {
        const items = [...state.adminAuditLogs].sort(
          (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
        );
        return {
          total: items.length,
          items: items.slice(offset, offset + limit).map(clone),
        };
      },

      insertSystemEvent: async (input) => {
        const rec: SystemEventRecord = {
          ...clone(input),
          id: randomUUID(),
          createdAt: getNow(),
        };
        state.systemEvents.push(rec);
        return clone(rec);
      },

      getDashboardMetrics: async (now) => {
        const users = Array.from(state.users.values());
        const dayAgo = new Date(now.getTime() - 86_400_000);
        let totalMuskMined = D(0);
        let totalMuskSold = D(0);
        let outstandingMusk = D(0);
        for (const t of state.tokenAccounts.values()) {
          totalMuskMined = totalMuskMined.plus(t.totalMinedMusk);
          totalMuskSold = totalMuskSold.plus(t.soldMusk);
          outstandingMusk = outstandingMusk.plus(t.availableMusk).plus(t.pendingMusk);
        }
        let totalUsdCredited = D(0);
        for (const u of state.usdAccounts.values()) {
          totalUsdCredited = totalUsdCredited.plus(u.totalEarnedUsd).plus(u.totalDepositedUsd);
        }
        const activeRocketDistribution: Record<string, number> = {};
        for (const ms of state.miningSessions.values()) {
          activeRocketDistribution[ms.activeRocketId] =
            (activeRocketDistribution[ms.activeRocketId] ?? 0) + 1;
        }
        const currentEconomy =
          state.economyVersions.find((e) => e.isCurrent) ?? state.economyVersions[0];
        const outstandingUsd = outstandingMusk.div(currentEconomy.muskPerUsd);

        return {
          totalUsers: users.length,
          activeUsers: users.filter((u) => u.accountStatus === 'ACTIVE').length,
          blockedUsers: users.filter((u) => u.accountStatus === 'BLOCKED').length,
          dailyActiveUsers: users.filter((u) => u.lastLoginAt >= dayAgo).length,
          totalMuskMined: totalMuskMined.toString(),
          totalMuskSold: totalMuskSold.toString(),
          totalUsdCredited: totalUsdCredited.toString(),
          totalDeposits: state.deposits.length,
          totalVerifiedDeposits: state.deposits.filter((d) => d.status === 'CONFIRMED').length,
          totalWithdrawals: state.withdrawals.length,
          pendingWithdrawals: state.withdrawals.filter((w) =>
            ['PENDING', 'UNDER_REVIEW', 'APPROVED', 'PROCESSING'].includes(w.status),
          ).length,
          totalRocketPurchases: state.rocketPurchases.filter((p) => p.status === 'Confirmed').length,
          activeRocketDistribution,
          totalReferralCount: state.referrals.length,
          outstandingTokenLiabilityUsd: outstandingUsd.toDecimalPlaces(6).toString(),
        };
      },
    };
  }
}
