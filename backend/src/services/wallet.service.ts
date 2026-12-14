import { Decimal } from 'decimal.js';
import { Repository } from '../database/repository.js';
import { D } from '../utils/decimal.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { hashRequestPayload } from '../utils/idempotency.js';
import { settleMiningInTx } from './mining.service.js';

export class WalletService {
  constructor(private readonly repo: Repository) {}

  public async getWalletBalance(userId: string) {
    return this.repo.withTransaction(async (tx) => {
      const settled = await settleMiningInTx(tx, userId, 'wallet_balance');
      const usd = await tx.getUsdAccount(userId);
      const economy = await tx.getCurrentEconomy(false);
      if (!usd) throw new NotFoundError('USD wallet account not found');

      const muskAvailable = D(settled.tokens.availableMusk);
      const estimatedUsdValue = muskAvailable
        .div(economy.muskPerUsd)
        .toDecimalPlaces(6, Decimal.ROUND_DOWN);

      return {
        musk: {
          totalMined: settled.tokens.totalMinedMusk,
          available: settled.tokens.availableMusk,
          sold: settled.tokens.soldMusk,
          pending: settled.tokens.pendingMusk,
          estimatedUsdValue: estimatedUsdValue.toString(),
        },
        usd: {
          walletBalance: usd.walletBalanceUsd,
          withdrawableBalance: usd.withdrawableBalanceUsd,
          reservedWithdrawal: usd.reservedWithdrawalUsd,
          totalEarned: usd.totalEarnedUsd,
          totalDeposited: usd.totalDepositedUsd,
          totalWithdrawn: usd.totalWithdrawnUsd,
        },
        exchangePolicy: {
          version: economy.version,
          muskPerUsd: economy.muskPerUsd,
          rateMuskPerUnit: '100',
          rateUsdPerUnit: '0.01',
          minimumSaleMusk: economy.minimumTokenSaleMusk,
        },
        economy,
        settled,
      };
    });
  }

  public async listTransactions(userId: string, limit = 50, offset = 0) {
    return this.repo.read(async (tx) => {
      const [walletTx, ledger] = await Promise.all([
        tx.listWalletTransactions(userId, limit, offset),
        tx.listLedgerEntries({ userId, limit, offset }),
      ]);
      return {
        walletTransactions: walletTx,
        ledgerEntries: ledger.items,
        totalLedgerEntries: ledger.total,
      };
    });
  }

  public async sellTokens(input: {
    userId: string;
    amountMusk: string | number;
    idempotencyKey?: string;
  }) {
    return this.repo.withTransaction(async (tx) => {
      const user = await tx.findUserById(input.userId, true);
      if (!user) throw new NotFoundError('User not found');
      if (user.accountStatus !== 'ACTIVE') {
        throw new ForbiddenError('Blocked or restricted accounts cannot sell tokens', 'ACCOUNT_BLOCKED');
      }

      const idempotencyScope = `token_sale:${user.id}`;
      const reqHash = hashRequestPayload({ amountMusk: String(input.amountMusk) });
      if (input.idempotencyKey) {
        const existingIdem = await tx.getIdempotencyKey(idempotencyScope, input.idempotencyKey);
        if (existingIdem) {
          if (existingIdem.requestHash !== reqHash) {
            throw new ConflictError('Idempotency key reused with different sale amount');
          }
          return existingIdem.responseBody as {
            soldMusk: string;
            creditedUsd: string;
            exchangeRateVersion: number;
            availableMuskAfter: string;
            walletBalanceUsdAfter: string;
            transactionId: string;
            createdAt: string;
          };
        }
      }

      // 1. Settle eligible mining rewards first inside the transaction
      const settled = await settleMiningInTx(tx, user.id, 'token_sale');
      const economy = await tx.getCurrentEconomy(true);
      const tokenAccount = await tx.getTokenAccount(user.id, true);
      const usdAccount = await tx.getUsdAccount(user.id, true);
      if (!tokenAccount || !usdAccount) {
        throw new Error('Token or USD account missing');
      }

      let sellAmount: Decimal;
      try {
        sellAmount = D(input.amountMusk);
      } catch {
        throw new BadRequestError('Invalid MUSK sale amount');
      }

      if (!sellAmount.isFinite() || sellAmount.lte(0)) {
        throw new BadRequestError('Sale amount must be greater than zero');
      }

      if (sellAmount.lt(economy.minimumTokenSaleMusk)) {
        throw new BadRequestError(
          `Minimum token sale is ${economy.minimumTokenSaleMusk} MUSK`,
          'BELOW_MINIMUM_SALE',
        );
      }

      const availableMuskBefore = D(tokenAccount.availableMusk);
      if (sellAmount.gt(availableMuskBefore)) {
        throw new BadRequestError(
          `Insufficient MUSK balance. Available: ${availableMuskBefore.toString()}`,
          'INSUFFICIENT_MUSK_BALANCE',
        );
      }

      // Exact decimal formula: USD = MUSK / 10,000
      const creditedUsd = sellAmount.div(economy.muskPerUsd).toDecimalPlaces(6, Decimal.ROUND_DOWN);
      if (creditedUsd.lte(0)) {
        throw new BadRequestError('Token sale amount yields zero USD credit');
      }

      const reserveRemaining = D(economy.rewardReserveUsd);
      if (creditedUsd.gt(reserveRemaining)) {
        throw new BadRequestError(
          'Platform reward reserve is insufficient to redeem this amount right now',
          'RESERVE_INSUFFICIENT',
        );
      }

      const now = await tx.now();
      const availableMuskAfter = availableMuskBefore.minus(sellAmount).toDecimalPlaces(8);
      const soldMuskAfter = D(tokenAccount.soldMusk).plus(sellAmount).toDecimalPlaces(8);
      const usdBefore = D(usdAccount.walletBalanceUsd);
      const usdAfter = usdBefore.plus(creditedUsd).toDecimalPlaces(6);
      const withdrawableAfter = D(usdAccount.withdrawableBalanceUsd)
        .plus(creditedUsd)
        .toDecimalPlaces(6);
      const totalEarnedAfter = D(usdAccount.totalEarnedUsd).plus(creditedUsd).toDecimalPlaces(6);

      await tx.upsertTokenAccount({
        ...tokenAccount,
        availableMusk: availableMuskAfter.toString(),
        soldMusk: soldMuskAfter.toString(),
        updatedAt: now,
      });

      await tx.upsertUsdAccount({
        ...usdAccount,
        walletBalanceUsd: usdAfter.toString(),
        withdrawableBalanceUsd: withdrawableAfter.toString(),
        totalEarnedUsd: totalEarnedAfter.toString(),
        updatedAt: now,
      });

      const walletTx = await tx.insertWalletTransaction({
        userId: user.id,
        kind: 'TOKEN_SALE',
        asset: 'MUSK',
        amount: sellAmount.toDecimalPlaces(8).toString(),
        usdEquivalent: creditedUsd.toString(),
        exchangeRateVersion: economy.version,
        status: 'COMPLETED',
        idempotencyKey: input.idempotencyKey ?? null,
        metadata: {
          muskPerUsd: economy.muskPerUsd,
        },
      });

      await tx.appendLedger({
        userId: user.id,
        transactionType: 'TOKEN_SALE',
        asset: 'MUSK',
        amount: sellAmount.toDecimalPlaces(8).toString(),
        direction: 'DEBIT',
        balanceBefore: availableMuskBefore.toString(),
        balanceAfter: availableMuskAfter.toString(),
        relatedOrderId: walletTx.id,
        idempotencyKey: input.idempotencyKey ?? null,
        metadata: { exchangeRateVersion: economy.version, creditedUsd: creditedUsd.toString() },
      });

      await tx.appendLedger({
        userId: user.id,
        transactionType: 'TOKEN_SALE',
        asset: 'USD',
        amount: creditedUsd.toString(),
        direction: 'CREDIT',
        balanceBefore: usdBefore.toString(),
        balanceAfter: usdAfter.toString(),
        relatedOrderId: walletTx.id,
        idempotencyKey: input.idempotencyKey ?? null,
        metadata: { exchangeRateVersion: economy.version, muskSold: sellAmount.toString() },
      });

      const result = {
        soldMusk: sellAmount.toDecimalPlaces(8).toString(),
        creditedUsd: creditedUsd.toString(),
        exchangeRateVersion: economy.version,
        availableMuskAfter: availableMuskAfter.toString(),
        walletBalanceUsdAfter: usdAfter.toString(),
        transactionId: walletTx.id,
        createdAt: walletTx.createdAt.toISOString(),
        settled,
      };

      if (input.idempotencyKey) {
        await tx.saveIdempotencyKey({
          scope: idempotencyScope,
          key: input.idempotencyKey,
          requestHash: reqHash,
          responseStatus: 200,
          responseBody: {
            soldMusk: result.soldMusk,
            creditedUsd: result.creditedUsd,
            exchangeRateVersion: result.exchangeRateVersion,
            availableMuskAfter: result.availableMuskAfter,
            walletBalanceUsdAfter: result.walletBalanceUsdAfter,
            transactionId: result.transactionId,
            createdAt: result.createdAt,
          },
        });
      }

      return result;
    });
  }
}
