import { env } from '../config/env.js';
import { Repository } from '../database/repository.js';
import { DepositDbRecord } from '../types/domain.js';
import { D } from '../utils/decimal.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
} from '../utils/errors.js';
import { ChainVerifierRegistry } from './blockchain/index.js';

export class DepositService {
  constructor(
    private readonly repo: Repository,
    private readonly verifiers: ChainVerifierRegistry,
  ) {}

  public async getDepositInstructions(userId: string) {
    return this.repo.read(async (tx) => {
      const [user, economy, depositsList, verification] = await Promise.all([
        tx.findUserById(userId),
        tx.getCurrentEconomy(),
        tx.listDeposits({ userId, limit: 20, offset: 0 }),
        tx.getVerificationRecord(userId),
      ]);
      if (!user) throw new NotFoundError('User not found');

      const latest = depositsList.items[0] ?? null;
      return {
        requiredAmountUsdt: Number(economy.verificationDepositUsd),
        refundCreditUsd: Number(economy.verificationDepositUsd),
        refundCredited: Boolean(verification?.verificationCreditAwarded),
        supportedNetworks: this.verifiers.getSupportedNetworks().map((n) => ({
          id: n.id,
          label: n.label,
          depositAddress: n.receivingWallet,
          tokenContract: n.tokenContract,
          memoNote: n.memoNote,
          available: n.available,
        })),
        latestDeposit: latest,
        deposits: depositsList.items,
        withdrawalUnlocked: user.withdrawalUnlocked,
      };
    });
  }

  public async createDepositRequest(input: {
    userId: string;
    networkId: string;
    amountUsdt?: string | number;
    purpose?: 'VERIFICATION' | 'WALLET_TOPUP';
  }): Promise<DepositDbRecord> {
    return this.repo.withTransaction(async (tx) => {
      const user = await tx.findUserById(input.userId, true);
      if (!user) throw new NotFoundError('User not found');
      if (user.accountStatus !== 'ACTIVE') {
        throw new ForbiddenError('Blocked accounts cannot create deposits', 'ACCOUNT_BLOCKED');
      }

      const economy = await tx.getCurrentEconomy(false);
      const network = this.verifiers.getNetwork(input.networkId);
      if (!network) {
        throw new BadRequestError(`Unsupported network "${input.networkId}"`);
      }
      if (!network.available) {
        throw new ServiceUnavailableError(
          `Deposits are unavailable for ${network.label} until treasury & verifier are configured`,
          'NETWORK_UNAVAILABLE',
        );
      }

      const purpose = input.purpose ?? 'VERIFICATION';
      const expected = D(
        input.amountUsdt !== undefined
          ? input.amountUsdt
          : purpose === 'VERIFICATION'
            ? economy.verificationDepositUsd
            : economy.minimumDepositUsdt,
      );

      if (expected.lt(economy.minimumDepositUsdt)) {
        throw new BadRequestError(
          `Minimum deposit amount is ${economy.minimumDepositUsdt} USDT`,
        );
      }
      if (purpose === 'VERIFICATION' && expected.lt(economy.verificationDepositUsd)) {
        throw new BadRequestError(
          `Verification deposit requires at least ${economy.verificationDepositUsd} USDT`,
        );
      }

      const now = await tx.now();
      return tx.insertDeposit({
        userId: user.id,
        purpose,
        networkId: network.id,
        tokenContract: network.tokenContract,
        receivingWallet: network.receivingWallet,
        expectedAmountUsdt: expected.toDecimalPlaces(6).toString(),
        actualAmountUsdt: null,
        txHash: null,
        senderAddress: null,
        confirmations: 0,
        status: 'PENDING',
        rejectionReason: null,
        verifiedAt: null,
        expiresAt: new Date(now.getTime() + 24 * 3600 * 1000),
      });
    });
  }

  public async submitAndVerifyDeposit(input: {
    userId: string;
    networkId: string;
    txHash: string;
    depositId?: string;
    purpose?: 'VERIFICATION' | 'WALLET_TOPUP';
  }): Promise<DepositDbRecord> {
    const cleanTxHash = input.txHash.trim();
    if (cleanTxHash.length < 16) {
      throw new BadRequestError('Invalid transaction hash format');
    }

    const prep = await this.repo.withTransaction(async (tx) => {
      const user = await tx.findUserById(input.userId, true);
      if (!user) throw new NotFoundError('User not found');
      if (user.accountStatus !== 'ACTIVE') {
        throw new ForbiddenError('Blocked accounts cannot submit deposits', 'ACCOUNT_BLOCKED');
      }

      const economy = await tx.getCurrentEconomy(false);
      const network = this.verifiers.getNetwork(input.networkId);
      if (!network) {
        throw new BadRequestError(`Unsupported network "${input.networkId}"`);
      }
      if (!network.available) {
        throw new ServiceUnavailableError(
          `Blockchain verification unavailable for ${network.label}`,
          'NETWORK_UNAVAILABLE',
        );
      }

      const [existingDepTx, existingRocketTx] = await Promise.all([
        tx.findDepositByTxHash(network.id, cleanTxHash),
        tx.findRocketPurchaseByTxHash(network.id, cleanTxHash),
      ]);
      if (existingDepTx && existingDepTx.id !== input.depositId) {
        throw new ConflictError('Transaction hash has already been submitted', 'TX_HASH_REUSED');
      }
      if (existingRocketTx) {
        throw new ConflictError('Transaction hash was already used for a rocket purchase', 'TX_HASH_REUSED');
      }

      let deposit: DepositDbRecord;
      if (input.depositId) {
        const found = await tx.findDepositById(input.depositId, true);
        if (!found || found.userId !== user.id) {
          throw new NotFoundError('Deposit order not found');
        }
        if (found.status === 'CONFIRMED') {
          return { alreadyConfirmed: found };
        }
        deposit = await tx.updateDeposit(found.id, {
          txHash: cleanTxHash,
          status: 'SUBMITTED',
        });
      } else {
        const purpose = input.purpose ?? 'VERIFICATION';
        const expected =
          purpose === 'VERIFICATION' ? economy.verificationDepositUsd : economy.minimumDepositUsdt;
        deposit = await tx.insertDeposit({
          userId: user.id,
          purpose,
          networkId: network.id,
          tokenContract: network.tokenContract,
          receivingWallet: network.receivingWallet,
          expectedAmountUsdt: expected,
          actualAmountUsdt: null,
          txHash: cleanTxHash,
          senderAddress: null,
          confirmations: 0,
          status: 'SUBMITTED',
          rejectionReason: null,
          verifiedAt: null,
          expiresAt: null,
        });
      }

      return { deposit, network, economy };
    });

    if ('alreadyConfirmed' in prep && prep.alreadyConfirmed) {
      return prep.alreadyConfirmed;
    }

    const { deposit, network } = prep;
    const verification = await this.verifiers.verify({
      networkId: network.id,
      txHash: cleanTxHash,
      expectedReceivingWallet: deposit.receivingWallet,
      expectedTokenContract: deposit.tokenContract,
      minAmountUsdt: deposit.expectedAmountUsdt,
      minConfirmations: env.MIN_DEPOSIT_CONFIRMATIONS,
    });

    return this.repo.withTransaction(async (tx) => {
      const lockedDeposit = await tx.findDepositById(deposit.id, true);
      if (!lockedDeposit) throw new NotFoundError('Deposit disappeared');
      if (lockedDeposit.status === 'CONFIRMED') return lockedDeposit;

      if (!verification.available) {
        await tx.updateDeposit(lockedDeposit.id, {
          status: 'SUBMITTED',
          rejectionReason: verification.reason ?? 'Verifier unavailable',
        });
        throw new ServiceUnavailableError(
          verification.reason ?? 'Blockchain verifier unavailable',
          'VERIFIER_UNAVAILABLE',
        );
      }

      if (verification.status === 'PENDING_CONFIRMATIONS') {
        return tx.updateDeposit(lockedDeposit.id, {
          status: 'VERIFYING',
          confirmations: verification.confirmations ?? 0,
          actualAmountUsdt: verification.actualAmountUsdt ?? null,
          senderAddress: verification.senderAddress ?? null,
          rejectionReason: verification.reason ?? null,
        });
      }

      if (!verification.verified) {
        return tx.updateDeposit(lockedDeposit.id, {
          status: 'REJECTED',
          confirmations: verification.confirmations ?? 0,
          actualAmountUsdt: verification.actualAmountUsdt ?? null,
          senderAddress: verification.senderAddress ?? null,
          rejectionReason: verification.reason ?? 'On-chain verification failed',
        });
      }

      // Confirmed on-chain! Atomically credit user wallet and unlock verification once
      const now = await tx.now();
      const confirmedAmount = D(verification.actualAmountUsdt ?? lockedDeposit.expectedAmountUsdt)
        .toDecimalPlaces(6);

      const user = await tx.findUserById(lockedDeposit.userId, true);
      const usdAccount = await tx.getUsdAccount(lockedDeposit.userId, true);
      const economy = await tx.getCurrentEconomy(false);
      if (!user || !usdAccount) throw new Error('User or USD account missing');

      const existingVerification = await tx.getVerificationRecord(user.id);
      const isVerificationCreditEligible =
        lockedDeposit.purpose === 'VERIFICATION' &&
        !existingVerification &&
        confirmedAmount.gte(economy.verificationDepositUsd);

      if (isVerificationCreditEligible && D(economy.rewardReserveUsd).lt(economy.verificationDepositUsd)) {
        return tx.updateDeposit(lockedDeposit.id, {
          status: 'REJECTED',
          rejectionReason: 'Project verification reserve is temporarily depleted',
        });
      }

      const confirmedDeposit = await tx.updateDeposit(lockedDeposit.id, {
        status: 'CONFIRMED',
        actualAmountUsdt: confirmedAmount.toString(),
        senderAddress: verification.senderAddress ?? null,
        confirmations: verification.confirmations ?? env.MIN_DEPOSIT_CONFIRMATIONS,
        rejectionReason: null,
        verifiedAt: now,
      });

      const usdBefore = D(usdAccount.walletBalanceUsd);
      const usdAfter = usdBefore.plus(confirmedAmount).toDecimalPlaces(6);
      const withdrawableAfter = D(usdAccount.withdrawableBalanceUsd)
        .plus(confirmedAmount)
        .toDecimalPlaces(6);
      const totalDepositedAfter = D(usdAccount.totalDepositedUsd)
        .plus(confirmedAmount)
        .toDecimalPlaces(6);

      await tx.upsertUsdAccount({
        ...usdAccount,
        walletBalanceUsd: usdAfter.toString(),
        withdrawableBalanceUsd: withdrawableAfter.toString(),
        totalDepositedUsd: totalDepositedAfter.toString(),
        updatedAt: now,
      });

      if (isVerificationCreditEligible) {
        await tx.insertVerificationRecord({
          userId: user.id,
          unlockedVia: 'deposit',
          depositId: confirmedDeposit.id,
          verificationCreditAwarded: true,
          creditAmountUsd: confirmedAmount.toString(),
          unlockedAt: now,
        });

        await tx.updateUser(user.id, {
          withdrawalUnlocked: true,
          withdrawalUnlockedVia: 'deposit',
          withdrawalUnlockedAt: now,
        });

        await tx.appendLedger({
          userId: user.id,
          transactionType: 'VERIFICATION_CREDIT',
          asset: 'USD',
          amount: confirmedAmount.toString(),
          direction: 'CREDIT',
          balanceBefore: usdBefore.toString(),
          balanceAfter: usdAfter.toString(),
          relatedOrderId: confirmedDeposit.id,
          idempotencyKey: `verify_credit:${confirmedDeposit.id}`,
          metadata: { networkId: confirmedDeposit.networkId, txHash: confirmedDeposit.txHash },
        });
      } else {
        await tx.appendLedger({
          userId: user.id,
          transactionType: 'DEPOSIT',
          asset: 'USD',
          amount: confirmedAmount.toString(),
          direction: 'CREDIT',
          balanceBefore: usdBefore.toString(),
          balanceAfter: usdAfter.toString(),
          relatedOrderId: confirmedDeposit.id,
          idempotencyKey: `deposit:${confirmedDeposit.id}`,
          metadata: { networkId: confirmedDeposit.networkId, txHash: confirmedDeposit.txHash },
        });
      }

      return confirmedDeposit;
    });
  }
}
