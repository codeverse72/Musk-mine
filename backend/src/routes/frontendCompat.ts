import { Decimal } from 'decimal.js';
import { NextFunction, Response, Router } from 'express';
import { z } from 'zod';
import { Repository } from '../database/repository.js';
import { AuthenticatedRequest, createAuthenticateMiddleware } from '../middleware/authenticate.js';
import { financialRateLimiter } from '../middleware/rateLimiter.js';
import { validateBody } from '../middleware/validateRequest.js';
import { formatFrontendUserProfile } from '../modules/users/index.js';
import { DepositService } from '../services/deposit.service.js';
import { buildFrontendMiningAndEnergyDtos, settleMiningInTx } from '../services/mining.service.js';
import { ReferralService } from '../services/referral.service.js';
import { RocketService } from '../services/rocket.service.js';
import { WalletService } from '../services/wallet.service.js';
import { WithdrawalService } from '../services/withdrawal.service.js';
import { D, toNumericNumber } from '../utils/decimal.js';

const PurchaseRocketSchema = z.object({
  rocketId: z.string().min(1),
  paymentMethod: z.enum(['usdt', 'usd_wallet']),
  idempotencyKey: z.string().min(4).max(128).optional(),
  networkId: z.string().optional(),
  txHash: z.string().optional(),
});

const ActivateRocketSchema = z.object({ rocketId: z.string().min(1) });
const SellSubmitSchema = z.object({ amountMusk: z.number().positive() });
const DepositSubmitSchema = z.object({ txHash: z.string().min(16), networkId: z.string().min(1) });
const WithdrawalRequestSchema = z.object({
  amountUsdt: z.number().positive(),
  network: z.string().min(2),
  destinationAddress: z.string().min(12),
});

/**
 * Compatibility API layer matching the exact endpoints and DTO shapes consumed by
 * the existing React + Vite frontend (`src/services/api.ts`).
 */
export function createFrontendCompatRouter(
  repo: Repository,
  services: {
    rocketService: RocketService;
    walletService: WalletService;
    depositService: DepositService;
    withdrawalService: WithdrawalService;
    referralService: ReferralService;
  },
): Router {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(repo);
  const authenticateAllowBlocked = createAuthenticateMiddleware(repo, { allowBlocked: true });

  router.get('/user/profile', authenticateAllowBlocked, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = await repo.read((tx) => tx.findUserById(req.authUser!.id));
      res.json(formatFrontendUserProfile(user ?? req.authUser!));
    } catch (err) {
      next(err);
    }
  });

  router.get('/tokens/balance', authenticateAllowBlocked, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const settled = await repo.withTransaction((tx) =>
        settleMiningInTx(tx, req.authUser!.id, 'compat_token_balance'),
      );
      res.json({
        availableBalanceMusk: toNumericNumber(settled.tokens.availableMusk, 4),
        baseMinedMusk: toNumericNumber(settled.tokens.totalMinedMusk, 4),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/mining/status', authenticateAllowBlocked, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const data = await repo.withTransaction(async (tx) => {
        const settled = await settleMiningInTx(tx, req.authUser!.id, 'compat_mining_status');
        const [owned, economy] = await Promise.all([
          tx.listUserRockets(req.authUser!.id),
          tx.getCurrentEconomy(false),
        ]);
        const dtos = buildFrontendMiningAndEnergyDtos(settled, economy.baseMiningRate, economy.basePowerKw);
        dtos.mining.ownedRocketIds = owned.map((o) => o.rocketId);
        return dtos.mining;
      });
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  router.get('/energy/status', authenticateAllowBlocked, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const data = await repo.withTransaction(async (tx) => {
        const settled = await settleMiningInTx(tx, req.authUser!.id, 'compat_energy_status');
        const economy = await tx.getCurrentEconomy(false);
        return buildFrontendMiningAndEnergyDtos(settled, economy.baseMiningRate, economy.basePowerKw).energy;
      });
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  router.post('/mining/toggle', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { toggleUserMiningInTx } = await import('../services/mining.service.js');
      const data = await repo.withTransaction(async (tx) => {
        const settled = await toggleUserMiningInTx(tx, req.authUser!.id);
        const [owned, economy] = await Promise.all([
          tx.listUserRockets(req.authUser!.id),
          tx.getCurrentEconomy(false),
        ]);
        const dtos = buildFrontendMiningAndEnergyDtos(settled, economy.baseMiningRate, economy.basePowerKw);
        dtos.mining.ownedRocketIds = owned.map((o) => o.rocketId);
        return dtos;
      });
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  router.get('/rockets', async (_req, res: Response, next: NextFunction) => {
    try {
      const catalog = await services.rocketService.listCatalog();
      res.json(
        catalog.map((r) => ({
          id: r.id,
          displayOrder: r.displayOrder,
          level: r.level,
          name: r.name,
          tierLabel: r.tierLabel,
          priceUsd: Number(r.priceUsd),
          currency: 'USD' as const,
          multiplier: Number(r.multiplier),
          powerOutputKw: Number(r.powerKw),
          powerOutputWatts: Number(r.powerWatts),
          miningRatePerMinute: Number(r.miningSpeedPerMin),
          miningRatePerHour: Number(r.miningSpeedPerHour),
          energyConsumptionPerHour: Number(r.energyConsumptionPerHourKwh),
          requiredLevel: r.requiredLevel,
          imagePath: r.imagePath,
          svgVariant: r.svgVariant,
          description: r.description,
        })),
      );
    } catch (err) {
      next(err);
    }
  });

  router.get('/rockets/payment-config', authenticate, (_req, res: Response) => {
    const cfg = services.rocketService.getPaymentConfig();
    res.json({
      usdWalletEnabled: cfg.usdWalletEnabled,
      usdtEnabled: cfg.usdtEnabled,
      supportedNetworks: cfg.supportedNetworks.map((n) => ({
        id: n.id,
        label: n.label,
        tokenContract: n.tokenContract,
        treasuryAddress: n.treasuryAddress,
        memoNote: n.memoNote,
      })),
    });
  });

  router.get('/rockets/purchases', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const list = await services.rocketService.listPurchases(req.authUser!.id);
      res.json(
        list.map((p) => ({
          id: p.id,
          idempotencyKey: p.idempotencyKey,
          rocketId: p.rocketId,
          rocketName: p.rocketName,
          amountUsd: Number(p.priceUsdt),
          currency: p.currency,
          paymentMethod: p.paymentMethod,
          networkLabel: p.networkId ?? undefined,
          txHash: p.txHash ?? undefined,
          status: p.status,
          createdAt: p.createdAt.toISOString(),
          confirmedAt: p.confirmedAt?.toISOString(),
          note: p.note ?? undefined,
        })),
      );
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/rockets/purchase',
    authenticate,
    financialRateLimiter,
    validateBody(PurchaseRocketSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const idempotencyKey = req.get('idempotency-key') || req.body.idempotencyKey || '';
        const result = await services.rocketService.purchaseRocket({
          userId: req.authUser!.id,
          rocketId: req.body.rocketId,
          paymentMethod: req.body.paymentMethod,
          idempotencyKey,
          networkId: req.body.networkId,
          txHash: req.body.txHash,
        });
        const [owned, economy] = await repo.read((tx) =>
          Promise.all([tx.listUserRockets(req.authUser!.id), tx.getCurrentEconomy()]),
        );
        const dtos = buildFrontendMiningAndEnergyDtos(result.settled, economy.baseMiningRate, economy.basePowerKw);
        dtos.mining.ownedRocketIds = owned.map((o) => o.rocketId);

        res.json({
          purchase: {
            id: result.purchase.id,
            idempotencyKey: result.purchase.idempotencyKey,
            rocketId: result.purchase.rocketId,
            rocketName: result.purchase.rocketName,
            amountUsd: Number(result.purchase.priceUsdt),
            currency: result.purchase.currency,
            paymentMethod: result.purchase.paymentMethod,
            networkLabel: result.purchase.networkId ?? undefined,
            txHash: result.purchase.txHash ?? undefined,
            status: result.purchase.status,
            createdAt: result.purchase.createdAt.toISOString(),
            confirmedAt: result.purchase.confirmedAt?.toISOString(),
            note: result.purchase.note ?? undefined,
          },
          mining: dtos.mining,
          energy: dtos.energy,
          usdCreditBalance: Number(result.usdBalance),
          userLevel: result.settled.user.level,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/rockets/activate',
    authenticate,
    validateBody(ActivateRocketSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const settled = await services.rocketService.activateOwnedRocket(
          req.authUser!.id,
          req.body.rocketId,
        );
        const [owned, economy] = await repo.read((tx) =>
          Promise.all([tx.listUserRockets(req.authUser!.id), tx.getCurrentEconomy()]),
        );
        const dtos = buildFrontendMiningAndEnergyDtos(settled, economy.baseMiningRate, economy.basePowerKw);
        dtos.mining.ownedRocketIds = owned.map((o) => o.rocketId);
        res.json({
          mining: dtos.mining,
          energy: dtos.energy,
          userLevel: settled.user.level,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  const buildCompatSellingConfig = (balance: Awaited<ReturnType<WalletService['getWalletBalance']>>) => {
    const reserveUsd = D(balance.economy.rewardReserveUsd);
    const dailyMusk = D(balance.settled.session.currentMiningRatePerMin).mul(60).mul(24);
    const dailyUsd = dailyMusk.div(balance.economy.muskPerUsd).toDecimalPlaces(4);
    return {
      rateMuskPerUnit: 100,
      rateUsdPerUnit: 0.01,
      minSellMusk: Number(balance.economy.minimumTokenSaleMusk),
      usdCreditBalance: Number(balance.usd.walletBalance),
      sellingEnabled: reserveUsd.gt(0),
      rewardReserveUsd: Number(reserveUsd.toString()),
      projectedDailyEmissionMusk: Number(dailyMusk.toString()),
      projectedDailyEmissionUsd: Number(dailyUsd.toString()),
      reserveSupported: reserveUsd.gt(0),
      maxRedeemableUsd: Number(reserveUsd.toString()),
      reserveStatusMessage: reserveUsd.gt(0)
        ? 'Platform reward reserve active'
        : 'Reward reserve temporarily depleted',
    };
  };

  router.get('/sell/info', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const balance = await services.walletService.getWalletBalance(req.authUser!.id);
      res.json(buildCompatSellingConfig(balance));
    } catch (err) {
      next(err);
    }
  });

  router.get('/sell/history', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const data = await services.walletService.listTransactions(req.authUser!.id, 50, 0);
      res.json(
        data.walletTransactions
          .filter((t) => t.kind === 'TOKEN_SALE')
          .map((t) => ({
            id: t.id,
            muskSold: Number(t.amount),
            usdCredited: Number(t.usdEquivalent),
            createdAt: t.createdAt.toISOString(),
            status: 'Completed' as const,
          })),
      );
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/sell/submit',
    authenticate,
    financialRateLimiter,
    validateBody(SellSubmitSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const sale = await services.walletService.sellTokens({
          userId: req.authUser!.id,
          amountMusk: req.body.amountMusk,
          idempotencyKey: req.get('idempotency-key') || undefined,
        });
        const balance = await services.walletService.getWalletBalance(req.authUser!.id);
        const [owned] = await repo.read((tx) => Promise.all([tx.listUserRockets(req.authUser!.id)]));
        const dtos = buildFrontendMiningAndEnergyDtos(
          balance.settled,
          balance.economy.baseMiningRate,
          balance.economy.basePowerKw,
        );
        dtos.mining.ownedRocketIds = owned.map((o) => o.rocketId);

        res.json({
          mining: dtos.mining,
          selling: buildCompatSellingConfig(balance),
          soldMusk: Number(sale.soldMusk),
          creditedUsd: Number(sale.creditedUsd),
          record: {
            id: sale.transactionId,
            muskSold: Number(sale.soldMusk),
            usdCredited: Number(sale.creditedUsd),
            createdAt: sale.createdAt,
            status: 'Completed' as const,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  const mapDepositCompat = (info: Awaited<ReturnType<DepositService['getDepositInstructions']>>) => {
    const latest = info.latestDeposit;
    const statusMap: Record<string, 'not_submitted' | 'pending_verification' | 'verified' | 'rejected'> = {
      PENDING: 'not_submitted',
      SUBMITTED: 'pending_verification',
      VERIFYING: 'pending_verification',
      CONFIRMED: 'verified',
      REJECTED: 'rejected',
      EXPIRED: 'rejected',
    };
    return {
      requiredAmountUsdt: info.requiredAmountUsdt,
      refundCreditUsd: info.refundCreditUsd,
      refundCredited: info.refundCredited,
      supportedNetworks: info.supportedNetworks.map((n) => ({
        id: n.id,
        label: n.label,
        depositAddress: n.depositAddress,
        memoNote: n.memoNote,
      })),
      submittedTxHash: latest?.txHash ?? null,
      selectedNetworkId: latest?.networkId ?? null,
      verificationStatus: latest ? (statusMap[latest.status] ?? 'not_submitted') : 'not_submitted',
      verifiedAt: latest?.verifiedAt?.toISOString(),
    };
  };

  router.get('/deposit/info', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const info = await services.depositService.getDepositInstructions(req.authUser!.id);
      res.json(mapDepositCompat(info));
    } catch (err) {
      next(err);
    }
  });

  router.get('/deposit/status', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const info = await services.depositService.getDepositInstructions(req.authUser!.id);
      res.json(mapDepositCompat(info));
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/deposit/submit',
    authenticate,
    financialRateLimiter,
    validateBody(DepositSubmitSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        await services.depositService.submitAndVerifyDeposit({
          userId: req.authUser!.id,
          networkId: req.body.networkId,
          txHash: req.body.txHash,
          purpose: 'VERIFICATION',
        });
        const info = await services.depositService.getDepositInstructions(req.authUser!.id);
        res.json(mapDepositCompat(info));
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/referrals/status', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const stats = await services.referralService.getStats(req.authUser!.id);
      res.json({
        verifiedCount: stats.verifiedCount,
        requiredCount: stats.requiredCount,
        referralCode: stats.referralCode,
        referralLink: stats.referralLink,
      });
    } catch (err) {
      next(err);
    }
  });

  const mapWithdrawalStatus = (s: string) => {
    if (s === 'PENDING') return 'Pending';
    if (s === 'UNDER_REVIEW') return 'Under Review';
    if (s === 'APPROVED') return 'Approved';
    if (s === 'PROCESSING') return 'Processing';
    if (s === 'COMPLETED') return 'Completed';
    return 'Rejected';
  };

  router.get('/withdrawals/eligibility', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const elig = await services.withdrawalService.getEligibility(req.authUser!.id);
      res.json({
        isUnlocked: elig.isUnlocked,
        unlockedVia: elig.unlockedVia,
        minimumWithdrawalUsdt: elig.minimumWithdrawalUsdt,
        availableWithdrawalUsdt: elig.availableWithdrawalUsdt,
        pendingWithdrawalUsdt: elig.pendingWithdrawalUsdt,
        supportedNetworks: elig.supportedNetworks,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/withdrawals/history', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const list = await services.withdrawalService.listWithdrawals(req.authUser!.id);
      res.json(
        list.items.map((w) => ({
          id: w.id,
          amountUsdt: Number(w.amountUsdt),
          network: w.network,
          destinationAddress: w.destinationAddress,
          status: mapWithdrawalStatus(w.status),
          createdAt: w.createdAt.toISOString(),
          txReference: w.txReference ?? undefined,
          note: w.note ?? undefined,
        })),
      );
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/withdrawals/request',
    authenticate,
    financialRateLimiter,
    validateBody(WithdrawalRequestSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const w = await services.withdrawalService.requestWithdrawal({
          userId: req.authUser!.id,
          amountUsdt: req.body.amountUsdt,
          network: req.body.network,
          destinationAddress: req.body.destinationAddress,
          idempotencyKey: req.get('idempotency-key') || undefined,
        });
        const elig = await services.withdrawalService.getEligibility(req.authUser!.id);
        res.json({
          eligibility: {
            isUnlocked: elig.isUnlocked,
            unlockedVia: elig.unlockedVia,
            minimumWithdrawalUsdt: elig.minimumWithdrawalUsdt,
            availableWithdrawalUsdt: elig.availableWithdrawalUsdt,
            pendingWithdrawalUsdt: elig.pendingWithdrawalUsdt,
            supportedNetworks: elig.supportedNetworks,
          },
          record: {
            id: w.id,
            amountUsdt: Number(w.amountUsdt),
            network: w.network,
            destinationAddress: w.destinationAddress,
            status: mapWithdrawalStatus(w.status),
            createdAt: w.createdAt.toISOString(),
            txReference: w.txReference ?? undefined,
            note: w.note ?? undefined,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
