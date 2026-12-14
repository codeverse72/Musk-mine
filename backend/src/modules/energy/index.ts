import { NextFunction, Response, Router } from 'express';
import { Repository } from '../../database/repository.js';
import { AuthenticatedRequest, createAuthenticateMiddleware } from '../../middleware/authenticate.js';
import { buildEnergyDto } from '../../services/energy.service.js';
import { settleMiningInTx } from '../../services/mining.service.js';

export function createEnergyModule(repo: Repository): Router {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(repo, { allowBlocked: true });

  router.get('/status', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const settled = await repo.withTransaction((tx) =>
        settleMiningInTx(tx, req.authUser!.id, 'energy_status'),
      );
      res.json({
        success: true,
        ...buildEnergyDto(settled.energy),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
