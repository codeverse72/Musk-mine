import { NextFunction, Response, Router } from 'express';
import { z } from 'zod';
import { Repository } from '../../database/repository.js';
import { AuthenticatedRequest, createAuthenticateMiddleware } from '../../middleware/authenticate.js';
import { financialRateLimiter } from '../../middleware/rateLimiter.js';
import { validateBody } from '../../middleware/validateRequest.js';
import { WithdrawalService } from '../../services/withdrawal.service.js';

const RequestWithdrawalSchema = z.object({
  amountUsdt: z.union([z.number().positive(), z.string().regex(/^\d+(\.\d+)?$/)]),
  network: z.string().min(2).max(64),
  destinationAddress: z.string().min(12).max(160),
  idempotencyKey: z.string().min(4).max(128).optional(),
});

export function createWithdrawalsModule(
  repo: Repository,
  withdrawalService: WithdrawalService,
): Router {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(repo);

  router.get('/eligibility', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const eligibility = await withdrawalService.getEligibility(req.authUser!.id);
      res.json({ success: true, ...eligibility });
    } catch (err) {
      next(err);
    }
  });

  router.get('/', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const list = await withdrawalService.listWithdrawals(req.authUser!.id);
      res.json({ success: true, ...list });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const withdrawal = await withdrawalService.getWithdrawalById(
        req.authUser!.id,
        String(req.params.id),
      );
      res.json({ success: true, withdrawal });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/',
    authenticate,
    financialRateLimiter,
    validateBody(RequestWithdrawalSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const idempotencyKey = req.get('idempotency-key') || req.body.idempotencyKey;
        const withdrawal = await withdrawalService.requestWithdrawal({
          userId: req.authUser!.id,
          amountUsdt: req.body.amountUsdt,
          network: req.body.network,
          destinationAddress: req.body.destinationAddress,
          idempotencyKey,
        });
        res.status(201).json({ success: true, withdrawal });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
