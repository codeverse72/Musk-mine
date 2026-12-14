import { Decimal } from 'decimal.js';
import { Repository } from '../database/repository.js';
import { AdminUserRecord, WithdrawalDbRecord } from '../types/domain.js';
import { D } from '../utils/decimal.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
} from '../utils/errors.js';

const SUPPORTED_WITHDRAWAL_NETWORKS = [
  'USDT (TON)',
  'USDT (TRC-20)',
  'USDT (BEP-20)',
];

export class WithdrawalService {
  constructor(private readonly repo: Repository) {}

  public async getEligibility(userId: string) {
    return this.repo.read(async (tx) => {
      const [user, usd, economy, withdrawals] = await Promise.all([
        tx.findUserById(userId),
        tx.getUsdAccount(userId),
        tx.getCurrentEconomy(),
        tx.listWithdrawals({ userId, limit: 50, offset: 0 }),
      ]);
      if (!user || !usd) throw new NotFoundError('User or USD wallet not found');

      return {
        isUnlocked: user.withdrawalUnlocked,
        unlockedVia: user.withdrawalUnlockedVia,
        minimumWithdrawalUsdt: Number(economy.minimumWithdrawalUsdt),
        withdrawalFeeUsdt: Number(economy.withdrawalFeeUsdt),
        availableWithdrawalUsdt: Number(usd.withdrawableBalanceUsd),
        pendingWithdrawalUsdt: Number(usd.reservedWithdrawalUsd),
        supportedNetworks: SUPPORTED_WITHDRAWAL_NETWORKS,
        withdrawals: withdrawals.items,
      };
    });
  }

  public async listWithdrawals(userId: string, limit = 50, offset = 0) {
    return this.repo.read((tx) => tx.listWithdrawals({ userId, limit, offset }));
  }

  public async getWithdrawalById(userId: string, withdrawalId: string): Promise<WithdrawalDbRecord> {
    return this.repo.read(async (tx) => {
      const w = await tx.findWithdrawalById(withdrawalId);
      if (!w || w.userId !== userId) {
        throw new NotFoundError('Withdrawal request not found');
      }
      return w;
    });
  }

  public async requestWithdrawal(input: {
    userId: string;
    amountUsdt: string | number;
    network: string;
    destinationAddress: string;
    idempotencyKey?: string;
  }): Promise<WithdrawalDbRecord> {
    return this.repo.withTransaction(async (tx) => {
      const user = await tx.findUserById(input.userId, true);
      if (!user) throw new NotFoundError('User not found');
      if (user.accountStatus !== 'ACTIVE') {
        throw new ForbiddenError('Blocked or restricted accounts cannot withdraw funds', 'ACCOUNT_BLOCKED');
      }

      const economy = await tx.getCurrentEconomy(false);
      if (economy.emergencyWithdrawalPaused) {
        throw new ServiceUnavailableError(
          'Withdrawals are temporarily paused by emergency control',
          'WITHDRAWALS_PAUSED',
        );
      }

      if (!user.withdrawalUnlocked) {
        throw new ForbiddenError(
          `Withdrawals are locked. Complete a $${economy.verificationDepositUsd} USDT verification deposit or ${economy.requiredVerifiedReferrals} verified referrals first.`,
          'WITHDRAWAL_LOCKED',
        );
      }

      if (input.idempotencyKey) {
        const existing = await tx.findWithdrawalByIdempotency(user.id, input.idempotencyKey);
        if (existing) return existing;
      }

      const cleanAddress = input.destinationAddress.trim();
      if (cleanAddress.length < 12) {
        throw new BadRequestError('Invalid destination wallet address');
      }

      const amount = D(input.amountUsdt).toDecimalPlaces(6, Decimal.ROUND_DOWN);
      if (!amount.isFinite() || amount.lte(0)) {
        throw new BadRequestError('Withdrawal amount must be positive');
      }
      if (amount.lt(economy.minimumWithdrawalUsdt)) {
        throw new BadRequestError(
          `Minimum withdrawal is ${economy.minimumWithdrawalUsdt} USDT`,
          'BELOW_MINIMUM_WITHDRAWAL',
        );
      }

      const fee = D(economy.withdrawalFeeUsdt).toDecimalPlaces(6);
      const netAmount = amount.minus(fee);
      if (netAmount.lte(0)) {
        throw new BadRequestError('Withdrawal amount must exceed configured withdrawal fee');
      }

      const usdAccount = await tx.getUsdAccount(user.id, true);
      if (!usdAccount) throw new Error('USD account missing');

      const withdrawableBefore = D(usdAccount.withdrawableBalanceUsd);
      if (amount.gt(withdrawableBefore)) {
        throw new BadRequestError(
          `Insufficient withdrawable USD balance ($${withdrawableBefore.toFixed(2)} available)`,
          'INSUFFICIENT_WITHDRAWABLE_BALANCE',
        );
      }

      const now = await tx.now();
      const withdrawableAfter = withdrawableBefore.minus(amount).toDecimalPlaces(6);
      const reservedAfter = D(usdAccount.reservedWithdrawalUsd).plus(amount).toDecimalPlaces(6);

      await tx.upsertUsdAccount({
        ...usdAccount,
        withdrawableBalanceUsd: withdrawableAfter.toString(),
        reservedWithdrawalUsd: reservedAfter.toString(),
        updatedAt: now,
      });

      const withdrawal = await tx.insertWithdrawal({
        userId: user.id,
        amountUsdt: amount.toString(),
        feeUsdt: fee.toString(),
        netAmountUsdt: netAmount.toString(),
        network: input.network.trim(),
        destinationAddress: cleanAddress,
        status: 'UNDER_REVIEW',
        idempotencyKey: input.idempotencyKey ?? null,
        txReference: null,
        note: 'Reserved in escrow; awaiting administrator approval and payout',
        reviewedByAdminId: null,
        reviewedAt: null,
        completedAt: null,
      });

      await tx.appendLedger({
        userId: user.id,
        transactionType: 'WITHDRAWAL_RESERVATION',
        asset: 'USD',
        amount: amount.toString(),
        direction: 'DEBIT',
        balanceBefore: withdrawableBefore.toString(),
        balanceAfter: withdrawableAfter.toString(),
        relatedOrderId: withdrawal.id,
        idempotencyKey: input.idempotencyKey ?? null,
        metadata: { network: withdrawal.network, destinationAddress: cleanAddress },
      });

      return withdrawal;
    });
  }

  /**
   * Admin approves and records actual payout txReference.
   * Prevents duplicate payouts by enforcing valid state transition under row lock.
   */
  public async approveAndCompleteWithdrawal(input: {
    withdrawalId: string;
    admin: AdminUserRecord;
    txReference: string;
    reason: string;
  }): Promise<WithdrawalDbRecord> {
    if (!input.txReference || input.txReference.trim().length < 6) {
      throw new BadRequestError('Payout txReference is required to mark withdrawal completed');
    }

    return this.repo.withTransaction(async (tx) => {
      const w = await tx.findWithdrawalById(input.withdrawalId, true);
      if (!w) throw new NotFoundError('Withdrawal not found');

      if (!['PENDING', 'UNDER_REVIEW', 'APPROVED', 'PROCESSING'].includes(w.status)) {
        throw new ConflictError(
          `Withdrawal cannot be completed from status "${w.status}"`,
          'INVALID_WITHDRAWAL_TRANSITION',
        );
      }

      const usdAccount = await tx.getUsdAccount(w.userId, true);
      if (!usdAccount) throw new Error('USD account missing');

      const amount = D(w.amountUsdt);
      const reservedBefore = D(usdAccount.reservedWithdrawalUsd);
      if (reservedBefore.lt(amount)) {
        throw new ConflictError('Reserved withdrawal funds mismatch');
      }

      const now = await tx.now();
      const walletBefore = D(usdAccount.walletBalanceUsd);
      const walletAfter = Decimal.max(0, walletBefore.minus(amount)).toDecimalPlaces(6);
      const reservedAfter = reservedBefore.minus(amount).toDecimalPlaces(6);
      const totalWithdrawnAfter = D(usdAccount.totalWithdrawnUsd).plus(amount).toDecimalPlaces(6);

      await tx.upsertUsdAccount({
        ...usdAccount,
        walletBalanceUsd: walletAfter.toString(),
        reservedWithdrawalUsd: reservedAfter.toString(),
        totalWithdrawnUsd: totalWithdrawnAfter.toString(),
        updatedAt: now,
      });

      const updated = await tx.updateWithdrawal(w.id, {
        status: 'COMPLETED',
        txReference: input.txReference.trim(),
        note: input.reason,
        reviewedByAdminId: input.admin.id,
        reviewedAt: now,
        completedAt: now,
      });

      await tx.appendLedger({
        userId: w.userId,
        transactionType: 'WITHDRAWAL_PAYOUT',
        asset: 'USD',
        amount: amount.toString(),
        direction: 'DEBIT',
        balanceBefore: walletBefore.toString(),
        balanceAfter: walletAfter.toString(),
        relatedOrderId: w.id,
        idempotencyKey: `payout:${w.id}`,
        metadata: { txReference: input.txReference.trim(), adminId: input.admin.id },
      });

      await tx.insertAdminAuditLog({
        adminId: input.admin.id,
        adminEmail: input.admin.email,
        adminRole: input.admin.role,
        action: 'WITHDRAWAL_APPROVE_COMPLETE',
        targetType: 'withdrawal',
        targetId: w.id,
        reason: input.reason,
        metadata: { userId: w.userId, amountUsdt: w.amountUsdt, txReference: input.txReference.trim() },
      });

      return updated;
    });
  }

  /** Admin rejects a pending/review withdrawal and releases reserved funds back to withdrawable USD. */
  public async rejectWithdrawal(input: {
    withdrawalId: string;
    admin: AdminUserRecord;
    reason: string;
  }): Promise<WithdrawalDbRecord> {
    return this.repo.withTransaction(async (tx) => {
      const w = await tx.findWithdrawalById(input.withdrawalId, true);
      if (!w) throw new NotFoundError('Withdrawal not found');

      if (!['PENDING', 'UNDER_REVIEW', 'APPROVED'].includes(w.status)) {
        throw new ConflictError(
          `Withdrawal cannot be rejected from status "${w.status}"`,
          'INVALID_WITHDRAWAL_TRANSITION',
        );
      }

      const usdAccount = await tx.getUsdAccount(w.userId, true);
      if (!usdAccount) throw new Error('USD account missing');

      const amount = D(w.amountUsdt);
      const reservedBefore = D(usdAccount.reservedWithdrawalUsd);
      const withdrawableBefore = D(usdAccount.withdrawableBalanceUsd);
      const now = await tx.now();

      const reservedAfter = Decimal.max(0, reservedBefore.minus(amount)).toDecimalPlaces(6);
      const withdrawableAfter = withdrawableBefore.plus(amount).toDecimalPlaces(6);

      await tx.upsertUsdAccount({
        ...usdAccount,
        reservedWithdrawalUsd: reservedAfter.toString(),
        withdrawableBalanceUsd: withdrawableAfter.toString(),
        updatedAt: now,
      });

      const updated = await tx.updateWithdrawal(w.id, {
        status: 'REJECTED',
        note: input.reason,
        reviewedByAdminId: input.admin.id,
        reviewedAt: now,
      });

      await tx.appendLedger({
        userId: w.userId,
        transactionType: 'WITHDRAWAL_RELEASE',
        asset: 'USD',
        amount: amount.toString(),
        direction: 'CREDIT',
        balanceBefore: withdrawableBefore.toString(),
        balanceAfter: withdrawableAfter.toString(),
        relatedOrderId: w.id,
        idempotencyKey: `release:${w.id}`,
        metadata: { reason: input.reason, adminId: input.admin.id },
      });

      await tx.insertAdminAuditLog({
        adminId: input.admin.id,
        adminEmail: input.admin.email,
        adminRole: input.admin.role,
        action: 'WITHDRAWAL_REJECT',
        targetType: 'withdrawal',
        targetId: w.id,
        reason: input.reason,
        metadata: { userId: w.userId, amountUsdt: w.amountUsdt },
      });

      return updated;
    });
  }
}
