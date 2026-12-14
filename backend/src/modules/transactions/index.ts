import { NextFunction, Response, Router } from 'express';
import { z } from 'zod';
import { Repository } from '../../database/repository.js';
import { AuthenticatedRequest, createAuthenticateMiddleware } from '../../middleware/authenticate.js';
import { validateQuery } from '../../middleware/validateRequest.js';

const LedgerQuery = z.object({
  transactionType: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export function createTransactionsModule(repo: Repository): Router {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(repo, { allowBlocked: true });

  router.get(
    '/',
    authenticate,
    validateQuery(LedgerQuery),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const { transactionType, limit, offset } = req.query as unknown as z.infer<typeof LedgerQuery>;
        const data = await repo.read((tx) =>
          tx.listLedgerEntries({
            userId: req.authUser!.id,
            transactionType,
            limit,
            offset,
          }),
        );
        res.json({ success: true, ...data });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
