import { NextFunction, Response, Router } from 'express';
import { z } from 'zod';
import { Repository } from '../../database/repository.js';
import { AuthenticatedRequest, createAuthenticateMiddleware } from '../../middleware/authenticate.js';
import { validateQuery } from '../../middleware/validateRequest.js';
import { WalletService } from '../../services/wallet.service.js';

const PaginationQuery = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export function createWalletModule(repo: Repository, walletService: WalletService): Router {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(repo, { allowBlocked: true });

  router.get('/balance', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const balance = await walletService.getWalletBalance(req.authUser!.id);
      res.json({
        success: true,
        musk: balance.musk,
        usd: balance.usd,
        exchangePolicy: balance.exchangePolicy,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/transactions',
    authenticate,
    validateQuery(PaginationQuery),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const { limit, offset } = req.query as unknown as z.infer<typeof PaginationQuery>;
        const data = await walletService.listTransactions(req.authUser!.id, limit, offset);
        res.json({
          success: true,
          ...data,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
