import jwt from 'jsonwebtoken';
import { EconomySettings } from '../config/economy.js';
import { env } from '../config/env.js';
import { Repository } from '../database/repository.js';
import { AdminJwtPayload } from '../middleware/adminAuth.js';
import { AdminRole, AdminUserRecord } from '../types/domain.js';
import {
  generateTotpSecret,
  hashPassword,
  sha256Hex,
  verifyPassword,
  verifyTotp,
} from '../utils/crypto.js';
import { D } from '../utils/decimal.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../utils/errors.js';

export class AdminService {
  constructor(private readonly repo: Repository) {}

  public async bootstrapSuperAdmin(input: {
    setupSecret: string;
    email: string;
    password: string;
    enableTotp?: boolean;
  }) {
    if (!env.ADMIN_SETUP_SECRET || input.setupSecret !== env.ADMIN_SETUP_SECRET) {
      throw new ForbiddenError('Invalid ADMIN_SETUP_SECRET', 'INVALID_SETUP_SECRET');
    }
    if (input.password.length < 12) {
      throw new BadRequestError('Admin password must be at least 12 characters');
    }

    return this.repo.withTransaction(async (tx) => {
      const count = await tx.countAdmins();
      if (count > 0) {
        throw new ConflictError('Initial admin has already been bootstrapped');
      }

      const totpSecret = input.enableTotp ? generateTotpSecret() : null;
      const admin = await tx.createAdminUser({
        email: input.email.trim().toLowerCase(),
        passwordHash: hashPassword(input.password),
        role: 'SUPER_ADMIN',
        totpSecret,
        totpEnabled: Boolean(input.enableTotp),
        isActive: true,
        lastLoginAt: null,
      });

      await tx.insertAdminAuditLog({
        adminId: admin.id,
        adminEmail: admin.email,
        adminRole: admin.role,
        action: 'ADMIN_BOOTSTRAP',
        targetType: 'admin_user',
        targetId: admin.id,
        reason: 'Initial SUPER_ADMIN bootstrap',
        metadata: { totpEnabled: admin.totpEnabled },
      });

      return {
        id: admin.id,
        email: admin.email,
        role: admin.role,
        totpEnabled: admin.totpEnabled,
        ...(totpSecret ? { totpSecret } : {}),
      };
    });
  }

  public async login(input: {
    email: string;
    password: string;
    totpCode?: string;
    ipAddress?: string;
  }) {
    return this.repo.withTransaction(async (tx) => {
      const admin = await tx.findAdminByEmail(input.email);
      if (!admin || !admin.isActive || !verifyPassword(input.password, admin.passwordHash)) {
        throw new UnauthorizedError('Invalid admin credentials', 'INVALID_ADMIN_CREDENTIALS');
      }

      if (admin.totpEnabled) {
        if (!admin.totpSecret || !input.totpCode || !verifyTotp(admin.totpSecret, input.totpCode)) {
          throw new UnauthorizedError('Invalid or missing TOTP MFA code', 'INVALID_TOTP');
        }
      }

      const now = await tx.now();
      await tx.updateAdminUser(admin.id, { lastLoginAt: now });

      const ttlSeconds = 12 * 3600;
      const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
      const jti = sha256Hex(`${admin.id}:${now.getTime()}:${Math.random()}`);
      const payload: AdminJwtPayload = {
        sub: admin.id,
        role: admin.role,
        type: 'admin',
        jti,
      };
      const token = jwt.sign(payload, env.ADMIN_JWT_SECRET, { expiresIn: ttlSeconds });

      await tx.createAdminSession({
        adminId: admin.id,
        tokenHash: sha256Hex(token),
        expiresAt,
        revokedAt: null,
        ipAddress: input.ipAddress ?? null,
      });

      await tx.insertAdminAuditLog({
        adminId: admin.id,
        adminEmail: admin.email,
        adminRole: admin.role,
        action: 'ADMIN_LOGIN',
        targetType: 'admin_session',
        targetId: admin.id,
        reason: 'Administrator sign-in',
        metadata: { ipAddress: input.ipAddress ?? null },
      });

      return {
        token,
        expiresAt,
        admin: {
          id: admin.id,
          email: admin.email,
          role: admin.role,
        },
      };
    });
  }

  public async getDashboard() {
    return this.repo.read(async (tx) => {
      const now = await tx.now();
      return tx.getDashboardMetrics(now);
    });
  }

  public async listUsers(options: { search?: string; status?: string; limit: number; offset: number }) {
    return this.repo.read((tx) => tx.listUsers(options));
  }

  public async getUserDetails(userId: string) {
    return this.repo.read(async (tx) => {
      const user = await tx.findUserById(userId);
      if (!user) throw new NotFoundError('User not found');

      const [
        mining,
        energy,
        tokens,
        usd,
        rockets,
        purchases,
        deposits,
        withdrawals,
        referrals,
      ] = await Promise.all([
        tx.getMiningSession(userId),
        tx.getEnergyAccount(userId),
        tx.getTokenAccount(userId),
        tx.getUsdAccount(userId),
        tx.listUserRockets(userId),
        tx.listRocketPurchases(userId),
        tx.listDeposits({ userId, limit: 50, offset: 0 }),
        tx.listWithdrawals({ userId, limit: 50, offset: 0 }),
        tx.listReferralsByReferrer(userId),
      ]);

      return {
        user,
        mining,
        energy,
        tokens,
        usd,
        rockets,
        purchases,
        deposits: deposits.items,
        withdrawals: withdrawals.items,
        referrals,
      };
    });
  }

  public async blockUser(input: { userId: string; admin: AdminUserRecord; reason: string }) {
    return this.repo.withTransaction(async (tx) => {
      const user = await tx.findUserById(input.userId, true);
      if (!user) throw new NotFoundError('User not found');

      const updated = await tx.updateUser(user.id, {
        accountStatus: 'BLOCKED',
        blockedReason: input.reason,
      });

      const session = await tx.getMiningSession(user.id, true);
      if (session) {
        await tx.upsertMiningSession({
          ...session,
          miningStatus: 'BLOCKED',
          updatedAt: await tx.now(),
        });
      }

      await tx.insertAdminAuditLog({
        adminId: input.admin.id,
        adminEmail: input.admin.email,
        adminRole: input.admin.role,
        action: 'USER_BLOCK',
        targetType: 'user',
        targetId: user.id,
        reason: input.reason,
        metadata: { previousStatus: user.accountStatus },
      });

      return updated;
    });
  }

  public async unblockUser(input: { userId: string; admin: AdminUserRecord; reason: string }) {
    return this.repo.withTransaction(async (tx) => {
      const user = await tx.findUserById(input.userId, true);
      if (!user) throw new NotFoundError('User not found');

      const updated = await tx.updateUser(user.id, {
        accountStatus: 'ACTIVE',
        blockedReason: null,
      });

      const session = await tx.getMiningSession(user.id, true);
      if (session && session.miningStatus === 'BLOCKED') {
        const now = await tx.now();
        await tx.upsertMiningSession({
          ...session,
          miningStatus: 'PAUSED',
          lastMiningSettlementAt: now,
          updatedAt: now,
        });
      }

      await tx.insertAdminAuditLog({
        adminId: input.admin.id,
        adminEmail: input.admin.email,
        adminRole: input.admin.role,
        action: 'USER_UNBLOCK',
        targetType: 'user',
        targetId: user.id,
        reason: input.reason,
        metadata: { previousStatus: user.accountStatus },
      });

      return updated;
    });
  }

  public async getEconomy() {
    return this.repo.read((tx) => tx.getCurrentEconomy());
  }

  public async updateEconomy(input: {
    admin: AdminUserRecord;
    reason: string;
    patch: Partial<Omit<EconomySettings, 'version' | 'isCurrent' | 'createdAt' | 'updatedByAdminId'>>;
  }) {
    return this.repo.withTransaction(async (tx) => {
      const current = await tx.getCurrentEconomy(true);
      const next: EconomySettings = {
        ...current,
        ...input.patch,
        version: current.version + 1,
        updatedByAdminId: input.admin.id,
        changeReason: input.reason,
        isCurrent: true,
        createdAt: await tx.now(),
      };

      const saved = await tx.insertEconomyVersion(next);

      await tx.insertAdminAuditLog({
        adminId: input.admin.id,
        adminEmail: input.admin.email,
        adminRole: input.admin.role,
        action: 'ECONOMY_UPDATE',
        targetType: 'economy_settings',
        targetId: String(saved.version),
        reason: input.reason,
        metadata: { previousVersion: current.version, patch: input.patch },
      });

      return saved;
    });
  }

  public async adjustUserUsdBalance(input: {
    userId: string;
    admin: AdminUserRecord;
    direction: 'CREDIT' | 'DEBIT';
    amountUsd: string | number;
    reason: string;
  }) {
    return this.repo.withTransaction(async (tx) => {
      const usd = await tx.getUsdAccount(input.userId, true);
      if (!usd) throw new NotFoundError('User USD account not found');
      const amt = D(input.amountUsd).toDecimalPlaces(6);
      if (amt.lte(0)) throw new BadRequestError('Adjustment amount must be positive');

      const before = D(usd.walletBalanceUsd);
      const after = input.direction === 'CREDIT' ? before.plus(amt) : before.minus(amt);
      if (after.lt(0)) {
        throw new BadRequestError('Adjustment would result in negative balance');
      }
      const withdrawableAfter =
        input.direction === 'CREDIT'
          ? D(usd.withdrawableBalanceUsd).plus(amt)
          : D(usd.withdrawableBalanceUsd).minus(amt);
      if (withdrawableAfter.lt(0)) {
        throw new BadRequestError('Adjustment exceeds withdrawable balance');
      }

      const now = await tx.now();
      const updated = await tx.upsertUsdAccount({
        ...usd,
        walletBalanceUsd: after.toDecimalPlaces(6).toString(),
        withdrawableBalanceUsd: withdrawableAfter.toDecimalPlaces(6).toString(),
        updatedAt: now,
      });

      await tx.appendLedger({
        userId: input.userId,
        transactionType: input.direction === 'CREDIT' ? 'ADMIN_CREDIT' : 'ADMIN_DEBIT',
        asset: 'USD',
        amount: amt.toString(),
        direction: input.direction,
        balanceBefore: before.toString(),
        balanceAfter: after.toString(),
        relatedOrderId: null,
        idempotencyKey: null,
        metadata: { adminId: input.admin.id, reason: input.reason },
      });

      await tx.insertAdminAuditLog({
        adminId: input.admin.id,
        adminEmail: input.admin.email,
        adminRole: input.admin.role,
        action: `ADMIN_USD_${input.direction}`,
        targetType: 'usd_account',
        targetId: input.userId,
        reason: input.reason,
        metadata: { amountUsd: amt.toString() },
      });

      return updated;
    });
  }

  public async listWithdrawals(options: { status?: string; limit: number; offset: number }) {
    return this.repo.read((tx) => tx.listWithdrawals(options));
  }

  public async listDeposits(options: { status?: string; limit: number; offset: number }) {
    return this.repo.read((tx) => tx.listDeposits(options));
  }

  public async listTransactions(options: { userId?: string; transactionType?: string; limit: number; offset: number }) {
    return this.repo.read((tx) => tx.listLedgerEntries(options));
  }

  public async listAuditLogs(limit: number, offset: number) {
    return this.repo.read((tx) => tx.listAdminAuditLogs(limit, offset));
  }

  public async createSubAdmin(input: {
    creator: AdminUserRecord;
    email: string;
    password: string;
    role: AdminRole;
    reason: string;
  }) {
    if (input.creator.role !== 'SUPER_ADMIN') {
      throw new ForbiddenError('Only SUPER_ADMIN can create administrator accounts');
    }
    return this.repo.withTransaction(async (tx) => {
      const existing = await tx.findAdminByEmail(input.email);
      if (existing) throw new ConflictError('Admin email already exists');

      const created = await tx.createAdminUser({
        email: input.email.trim().toLowerCase(),
        passwordHash: hashPassword(input.password),
        role: input.role,
        totpSecret: null,
        totpEnabled: false,
        isActive: true,
        lastLoginAt: null,
      });

      await tx.insertAdminAuditLog({
        adminId: input.creator.id,
        adminEmail: input.creator.email,
        adminRole: input.creator.role,
        action: 'ADMIN_USER_CREATE',
        targetType: 'admin_user',
        targetId: created.id,
        reason: input.reason,
        metadata: { role: created.role, email: created.email },
      });

      return { id: created.id, email: created.email, role: created.role };
    });
  }
}
