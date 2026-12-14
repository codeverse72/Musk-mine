import { NextFunction, Response, Router } from 'express';
import { Repository } from '../../database/repository.js';
import { AuthenticatedRequest, createAuthenticateMiddleware } from '../../middleware/authenticate.js';
import {
  buildMiningStatusV1Dto,
  settleMiningInTx,
  toggleUserMiningInTx,
} from '../../services/mining.service.js';

export function createMiningModule(repo: Repository): Router {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(repo, { allowBlocked: true });

  router.get('/status', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const settled = await repo.withTransaction((tx) =>
        settleMiningInTx(tx, req.authUser!.id, 'mining_status'),
      );
      res.json({
        success: true,
        ...buildMiningStatusV1Dto(settled),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/toggle', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const settled = await repo.withTransaction((tx) =>
        toggleUserMiningInTx(tx, req.authUser!.id),
      );
      res.json({
        success: true,
        ...buildMiningStatusV1Dto(settled),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
