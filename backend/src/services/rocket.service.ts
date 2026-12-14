import { Decimal } from 'decimal.js';
import { env } from '../config/env.js';
import { RocketDefinition } from '../config/rockets.js';
import { Repository, TxContext } from '../database/repository.js';
import { RocketPaymentMethod, RocketPurchaseDbRecord } from '../types/domain.js';
import { D } from '../utils/decimal.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
} from '../utils/errors.js';
import { ChainVerifierRegistry } from './blockchain/index.js';
import { settleMiningInTx, SettledUserState } from './mining.service.js';

export interface PurchaseRocketInput {
  userId: string;
  rocketId: string;
  paymentMethod: RocketPaymentMethod;
  idempotencyKey: string;
  networkId?: string;
  txHash?: string;
}

export interface PurchaseRocketResult {
  purchase: RocketPurchaseDbRecord;
  settled: SettledUserState;
  usdBalance: string;
}

async function activateRocketInTx(
  tx: TxContext,
  userId: string,
  rocket: RocketDefinition,
  purchaseId: string | null,
  acquiredVia: 'PURCHASE' | 'STARTER' | 'ADMIN_GRANT',
): Promise<SettledUserState> {
  // 1. Always settle previous mining rewards under old rocket rate first
  const settled = await settleMiningInTx(tx, userId, `rocket_activate:${rocket.id}`);
  const now = await tx.now();

  // 2. Deactivate old rockets and record/activate new rocket (multipliers never stack)
  await tx.deactivateAllUserRockets(userId);
  await tx.upsertUserRocket({
    userId,
    rocketId: rocket.id,
    isActive: true,
    acquiredVia,
    purchaseId,
    activatedAt: now,
  });

  // 3. Update mining session rate & power cleanly
  const economy = await tx.getCurrentEconomy(false);
  const newConsumption = D(rocket.powerKw).mul(economy.energyConsumptionFactor);
  const canMine =
    settled.user.accountStatus === 'ACTIVE' &&
    !economy.globalMiningPaused &&
    D(settled.energy.energyAvailableKwh).gt(0);

  const updatedEnergy = await tx.upsertEnergyAccount({
    ...settled.energy,
    consumptionPerHourKwh: newConsumption.toDecimalPlaces(6).toString(),
    lastSettledAt: now,
    updatedAt: now,
  });

  const updatedSession = await tx.upsertMiningSession({
    ...settled.session,
    activeRocketId: rocket.id,
    currentMiningRatePerMin: rocket.miningSpeedPerMin,
    currentPowerKw: rocket.powerKw,
    miningStatus: canMine ? 'ACTIVE' : settled.session.miningStatus,
    lastMiningSettlementAt: now,
    updatedAt: now,
  });

  const nextLevel = Math.max(settled.user.level, rocket.level);
  const updatedUser =
    nextLevel !== settled.user.level
      ? await tx.updateUser(userId, { level: nextLevel })
      : settled.user;

  return {
    ...settled,
    user: updatedUser,
    session: updatedSession,
    energy: updatedEnergy,
    activeRocket: rocket,
  };
}

export class RocketService {
  constructor(
    private readonly repo: Repository,
    private readonly verifiers: ChainVerifierRegistry,
  ) {}

  public async listCatalog(): Promise<RocketDefinition[]> {
    return this.repo.read((tx) => tx.listRockets());
  }

  public async listOwnedRockets(userId: string) {
    return this.repo.read(async (tx) => {
      const [catalog, owned] = await Promise.all([tx.listRockets(), tx.listUserRockets(userId)]);
      const ownedMap = new Map(owned.map((o) => [o.rocketId, o]));
      return catalog
        .filter((r) => ownedMap.has(r.id))
        .map((r) => ({
          ...r,
          isActive: ownedMap.get(r.id)?.isActive ?? false,
          acquiredVia: ownedMap.get(r.id)?.acquiredVia ?? 'PURCHASE',
          activatedAt: ownedMap.get(r.id)?.activatedAt ?? null,
        }));
    });
  }

  public async listPurchases(userId: string): Promise<RocketPurchaseDbRecord[]> {
    return this.repo.read((tx) => tx.listRocketPurchases(userId));
  }

  public getPaymentConfig() {
    const networks = this.verifiers.getSupportedNetworks();
    return {
      usdWalletEnabled: true,
      usdtEnabled: true,
      supportedNetworks: networks.map((n) => ({
        id: n.id,
        label: n.label,
        tokenContract: n.tokenContract,
        treasuryAddress: n.receivingWallet,
        memoNote: n.memoNote,
        available: n.available,
      })),
    };
  }

  public async purchaseRocket(input: PurchaseRocketInput): Promise<PurchaseRocketResult> {
    if (!input.idempotencyKey || input.idempotencyKey.trim().length < 4) {
      throw new BadRequestError('Idempotency key is required for rocket purchases', 'IDEMPOTENCY_REQUIRED');
    }

    // Pre-check idempotency and verify on-chain outside lock if USDT
    const precheck = await this.repo.withTransaction(async (tx) => {
      const user = await tx.findUserById(input.userId, true);
      if (!user) throw new NotFoundError('User not found');
      if (user.accountStatus !== 'ACTIVE') {
        throw new ForbiddenError('Blocked or restricted accounts cannot purchase rockets', 'ACCOUNT_BLOCKED');
      }

      const economy = await tx.getCurrentEconomy(false);
      if (economy.rocketPurchasePaused) {
        throw new ServiceUnavailableError('Rocket purchases are temporarily paused', 'PURCHASES_PAUSED');
      }

      const existingOrder = await tx.findRocketPurchaseByIdempotency(user.id, input.idempotencyKey);
      if (existingOrder) {
        const settled = await settleMiningInTx(tx, user.id, 'rocket_purchase_idempotent');
        const usd = await tx.getUsdAccount(user.id);
        return {
          existing: {
            purchase: existingOrder,
            settled,
            usdBalance: usd?.walletBalanceUsd ?? '0',
          },
        };
      }

      const rocket = await tx.getRocketById(input.rocketId);
      if (!rocket || !rocket.isActive) {
        throw new NotFoundError(`Rocket "${input.rocketId}" not found`);
      }

      const owned = await tx.listUserRockets(user.id);
      if (owned.some((o) => o.rocketId === rocket.id)) {
        throw new ConflictError(`You already own ${rocket.name}`, 'ROCKET_ALREADY_OWNED');
      }

      const price = D(rocket.priceUsd);
      if (price.lte(0)) {
        throw new BadRequestError('Starter rocket cannot be purchased');
      }

      if (input.paymentMethod === 'usd_wallet') {
        const settled = await settleMiningInTx(tx, user.id, `rocket_purchase_usd:${rocket.id}`);
        const usdAccount = await tx.getUsdAccount(user.id, true);
        if (!usdAccount) throw new Error('USD account missing');

        const balanceBefore = D(usdAccount.walletBalanceUsd);
        if (balanceBefore.lt(price)) {
          throw new BadRequestError(
            `Insufficient USD wallet balance. Required $${price.toFixed(2)}, available $${balanceBefore.toFixed(2)}.`,
            'INSUFFICIENT_USD_BALANCE',
          );
        }

        const balanceAfter = balanceBefore.minus(price);
        const withdrawableAfter = Decimal.max(0, D(usdAccount.withdrawableBalanceUsd).minus(price));
        const now = await tx.now();

        const purchase = await tx.insertRocketPurchase({
          userId: user.id,
          rocketId: rocket.id,
          rocketName: rocket.name,
          priceUsdt: price.toFixed(6),
          currency: 'USD',
          paymentMethod: 'usd_wallet',
          networkId: null,
          txHash: null,
          status: 'Confirmed',
          idempotencyKey: input.idempotencyKey,
          note: 'Paid via internal USD wallet balance',
          confirmedAt: now,
        });

        await tx.upsertUsdAccount({
          ...usdAccount,
          walletBalanceUsd: balanceAfter.toDecimalPlaces(6).toString(),
          withdrawableBalanceUsd: withdrawableAfter.toDecimalPlaces(6).toString(),
          updatedAt: now,
        });

        await tx.appendLedger({
          userId: user.id,
          transactionType: 'ROCKET_PURCHASE',
          asset: 'USD',
          amount: price.toFixed(6),
          direction: 'DEBIT',
          balanceBefore: balanceBefore.toString(),
          balanceAfter: balanceAfter.toString(),
          relatedOrderId: purchase.id,
          idempotencyKey: input.idempotencyKey,
          metadata: { rocketId: rocket.id, rocketName: rocket.name },
        });

        await tx.insertWalletTransaction({
          userId: user.id,
          kind: 'ROCKET_PURCHASE',
          asset: 'USD',
          amount: price.toFixed(6),
          usdEquivalent: price.toFixed(6),
          exchangeRateVersion: economy.version,
          status: 'COMPLETED',
          idempotencyKey: input.idempotencyKey,
          metadata: { rocketId: rocket.id },
        });

        const activated = await activateRocketInTx(tx, user.id, rocket, purchase.id, 'PURCHASE');
        return {
          existing: {
            purchase,
            settled: activated,
            usdBalance: balanceAfter.toDecimalPlaces(6).toString(),
          },
        };
      }

      // USDT on-chain payment path: create Pending order first, never activate before chain confirmation
      if (!input.networkId || !input.txHash) {
        throw new BadRequestError('networkId and txHash are required for USDT rocket purchases');
      }

      const network = this.verifiers.getNetwork(input.networkId);
      if (!network) {
        throw new BadRequestError(`Unsupported payment network "${input.networkId}"`);
      }
      if (!network.available) {
        throw new ServiceUnavailableError(
          `Payment verification is currently unavailable for ${network.label}`,
          'NETWORK_UNAVAILABLE',
        );
      }

      const [dupRocketTx, dupDepositTx] = await Promise.all([
        tx.findRocketPurchaseByTxHash(network.id, input.txHash),
        tx.findDepositByTxHash(network.id, input.txHash),
      ]);
      if (dupRocketTx || dupDepositTx) {
        throw new ConflictError('This transaction hash has already been used', 'TX_HASH_REUSED');
      }

      const pendingPurchase = await tx.insertRocketPurchase({
        userId: user.id,
        rocketId: rocket.id,
        rocketName: rocket.name,
        priceUsdt: price.toFixed(6),
        currency: 'USDT',
        paymentMethod: 'usdt',
        networkId: network.id,
        txHash: input.txHash.trim(),
        status: 'Pending',
        idempotencyKey: input.idempotencyKey,
        note: `Awaiting on-chain ${network.label} verification`,
        confirmedAt: null,
      });

      return { pendingPurchase, rocket, network };
    });

    if ('existing' in precheck && precheck.existing) {
      return precheck.existing;
    }

    const { pendingPurchase, rocket, network } = precheck;
    const verification = await this.verifiers.verify({
      networkId: network.id,
      txHash: input.txHash!.trim(),
      expectedReceivingWallet: network.receivingWallet,
      expectedTokenContract: network.tokenContract,
      minAmountUsdt: rocket.priceUsd,
      minConfirmations: env.MIN_DEPOSIT_CONFIRMATIONS,
    });

    return this.repo.withTransaction(async (tx) => {
      const order = await tx.findRocketPurchaseByIdempotency(input.userId, input.idempotencyKey);
      if (!order) throw new Error('Pending purchase disappeared');

      if (!verification.available) {
        await tx.updateRocketPurchase(order.id, {
          status: 'Failed',
          note: verification.reason ?? 'Blockchain verifier unavailable',
        });
        throw new ServiceUnavailableError(
          verification.reason ?? 'Blockchain verification service unavailable',
          'VERIFIER_UNAVAILABLE',
        );
      }

      if (verification.status === 'PENDING_CONFIRMATIONS') {
        const updatedOrder = await tx.updateRocketPurchase(order.id, {
          status: 'Pending',
          note: verification.reason ?? 'Waiting for blockchain confirmations',
        });
        const settled = await settleMiningInTx(tx, input.userId, 'rocket_purchase_pending');
        const usd = await tx.getUsdAccount(input.userId);
        return {
          purchase: updatedOrder,
          settled,
          usdBalance: usd?.walletBalanceUsd ?? '0',
        };
      }

      if (!verification.verified) {
        await tx.updateRocketPurchase(order.id, {
          status: 'Failed',
          note: verification.reason ?? 'On-chain USDT payment validation failed',
        });
        throw new BadRequestError(
          verification.reason ?? 'On-chain USDT payment validation failed',
          'PAYMENT_VERIFICATION_FAILED',
        );
      }

      const now = await tx.now();
      const confirmed = await tx.updateRocketPurchase(order.id, {
        status: 'Confirmed',
        note: `Verified on ${network.label} (${verification.confirmations ?? env.MIN_DEPOSIT_CONFIRMATIONS} confirmations)`,
        confirmedAt: now,
      });

      const usd = await tx.getUsdAccount(input.userId, true);
      const usdBal = usd?.walletBalanceUsd ?? '0';
      await tx.appendLedger({
        userId: input.userId,
        transactionType: 'ROCKET_PURCHASE',
        asset: 'USDT',
        amount: verification.actualAmountUsdt ?? rocket.priceUsd,
        direction: 'DEBIT',
        balanceBefore: verification.actualAmountUsdt ?? rocket.priceUsd,
        balanceAfter: '0',
        relatedOrderId: confirmed.id,
        idempotencyKey: input.idempotencyKey,
        metadata: {
          rocketId: rocket.id,
          networkId: network.id,
          txHash: input.txHash,
          senderAddress: verification.senderAddress,
        },
      });

      const activated = await activateRocketInTx(tx, input.userId, rocket, confirmed.id, 'PURCHASE');
      return {
        purchase: confirmed,
        settled: activated,
        usdBalance: usdBal,
      };
    });
  }

  public async activateOwnedRocket(userId: string, rocketId: string): Promise<SettledUserState> {
    return this.repo.withTransaction(async (tx) => {
      const user = await tx.findUserById(userId, true);
      if (!user) throw new NotFoundError('User not found');
      if (user.accountStatus !== 'ACTIVE') {
        throw new ForbiddenError('Blocked accounts cannot switch rockets', 'ACCOUNT_BLOCKED');
      }

      const owned = await tx.listUserRockets(userId);
      if (!owned.some((o) => o.rocketId === rocketId)) {
        throw new ForbiddenError('You do not own this rocket yet. Purchase it first.', 'ROCKET_NOT_OWNED');
      }

      const rocket = await tx.getRocketById(rocketId);
      if (!rocket || !rocket.isActive) {
        throw new NotFoundError(`Rocket "${rocketId}" not found`);
      }

      return activateRocketInTx(tx, userId, rocket, null, 'PURCHASE');
    });
  }
}
