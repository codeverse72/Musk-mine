import { NextFunction, Response, Router } from 'express';
import { z } from 'zod';
import { Repository } from '../../database/repository.js';
import { AuthenticatedRequest, createAuthenticateMiddleware } from '../../middleware/authenticate.js';
import { financialRateLimiter } from '../../middleware/rateLimiter.js';
import { validateBody } from '../../middleware/validateRequest.js';
import { WalletService } from '../../services/wallet.service.js';

const SellTokensSchema = z.object({
  amountMusk: z.union([z.number().positive(), z.string().regex(/^\d+(\.\d+)?$/)]),
  idempotencyKey: z.string().min(4).max(128).optional(),
});

export function createTokensModule(repo: Repository, walletService: WalletService): Router {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(repo);

  router.get('/balance', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const balance = await walletService.getWalletBalance(req.authUser!.id);
      res.json({
        success: true,
        ...balance.musk,
        exchangePolicy: balance.exchangePolicy,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/sell',
    authenticate,
    financialRateLimiter,
    validateBody(SellTokensSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const idempotencyKey = req.get('idempotency-key') || req.body.idempotencyKey;
        const result = await walletService.sellTokens({
          userId: req.authUser!.id,
          amountMusk: req.body.amountMusk,
          idempotencyKey,
        });
        res.json({
          success: true,
          soldMusk: result.soldMusk,
          creditedUsd: result.creditedUsd,
          exchangeRateVersion: result.exchangeRateVersion,
          availableMuskAfter: result.availableMuskAfter,
          walletBalanceUsdAfter: result.walletBalanceUsdAfter,
          transactionId: result.transactionId,
          createdAt: result.createdAt,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
