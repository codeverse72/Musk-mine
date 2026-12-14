import { NextFunction, Response, Router } from 'express';
import { z } from 'zod';
import { Repository } from '../../database/repository.js';
import { AuthenticatedRequest, createAuthenticateMiddleware } from '../../middleware/authenticate.js';
import { financialRateLimiter } from '../../middleware/rateLimiter.js';
import { validateBody } from '../../middleware/validateRequest.js';
import { DepositService } from '../../services/deposit.service.js';

const CreateDepositSchema = z.object({
  networkId: z.string().min(1),
  amountUsdt: z.union([z.number().positive(), z.string().regex(/^\d+(\.\d+)?$/)]).optional(),
  purpose: z.enum(['VERIFICATION', 'WALLET_TOPUP']).optional(),
});

const SubmitDepositTxSchema = z.object({
  networkId: z.string().min(1),
  txHash: z.string().min(16).max(160),
  depositId: z.string().uuid().optional(),
  purpose: z.enum(['VERIFICATION', 'WALLET_TOPUP']).optional(),
});

export function createDepositsModule(repo: Repository, depositService: DepositService): Router {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(repo);

  router.get('/', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const info = await depositService.getDepositInstructions(req.authUser!.id);
      res.json({ success: true, ...info });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/',
    authenticate,
    financialRateLimiter,
    validateBody(CreateDepositSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const deposit = await depositService.createDepositRequest({
          userId: req.authUser!.id,
          networkId: req.body.networkId,
          amountUsdt: req.body.amountUsdt,
          purpose: req.body.purpose,
        });
        res.status(201).json({ success: true, deposit });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/submit',
    authenticate,
    financialRateLimiter,
    validateBody(SubmitDepositTxSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const deposit = await depositService.submitAndVerifyDeposit({
          userId: req.authUser!.id,
          networkId: req.body.networkId,
          txHash: req.body.txHash,
          depositId: req.body.depositId,
          purpose: req.body.purpose,
        });
        res.json({ success: true, deposit });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
