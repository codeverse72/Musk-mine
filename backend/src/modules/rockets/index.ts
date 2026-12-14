import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { Repository } from '../../database/repository.js';
import { AuthenticatedRequest, createAuthenticateMiddleware } from '../../middleware/authenticate.js';
import { financialRateLimiter } from '../../middleware/rateLimiter.js';
import { validateBody } from '../../middleware/validateRequest.js';
import { buildMiningStatusV1Dto } from '../../services/mining.service.js';
import { RocketService } from '../../services/rocket.service.js';

const PurchaseRocketSchema = z.object({
  rocketId: z.string().min(1),
  paymentMethod: z.enum(['usdt', 'usd_wallet']),
  idempotencyKey: z.string().min(4).max(128).optional(),
  networkId: z.string().optional(),
  txHash: z.string().optional(),
});

const ActivateRocketSchema = z.object({
  rocketId: z.string().min(1),
});

export function createRocketsModule(repo: Repository, rocketService: RocketService): Router {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(repo);

  router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const rockets = await rocketService.listCatalog();
      res.json({ success: true, rockets });
    } catch (err) {
      next(err);
    }
  });

  router.get('/payment-config', authenticate, (_req: AuthenticatedRequest, res: Response) => {
    res.json({
      success: true,
      ...rocketService.getPaymentConfig(),
    });
  });

  router.get('/owned', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const rockets = await rocketService.listOwnedRockets(req.authUser!.id);
      res.json({ success: true, rockets });
    } catch (err) {
      next(err);
    }
  });

  router.get('/purchases', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const purchases = await rocketService.listPurchases(req.authUser!.id);
      res.json({ success: true, purchases });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/purchase',
    authenticate,
    financialRateLimiter,
    validateBody(PurchaseRocketSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const headerIdem = req.get('idempotency-key');
        const idempotencyKey = headerIdem || req.body.idempotencyKey || '';
        const result = await rocketService.purchaseRocket({
          userId: req.authUser!.id,
          rocketId: req.body.rocketId,
          paymentMethod: req.body.paymentMethod,
          idempotencyKey,
          networkId: req.body.networkId,
          txHash: req.body.txHash,
        });

        res.json({
          success: true,
          purchase: result.purchase,
          usdBalance: result.usdBalance,
          mining: buildMiningStatusV1Dto(result.settled),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/activate',
    authenticate,
    validateBody(ActivateRocketSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const settled = await rocketService.activateOwnedRocket(req.authUser!.id, req.body.rocketId);
        res.json({
          success: true,
          mining: buildMiningStatusV1Dto(settled),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
