import { NextFunction, Response, Router } from 'express';
import { Repository } from '../../database/repository.js';
import { AuthenticatedRequest, createAuthenticateMiddleware } from '../../middleware/authenticate.js';
import { ReferralService } from '../../services/referral.service.js';

export function createReferralsModule(repo: Repository, referralService: ReferralService): Router {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(repo);

  router.get('/stats', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const stats = await referralService.getStats(req.authUser!.id);
      res.json({ success: true, ...stats });
    } catch (err) {
      next(err);
    }
  });

  router.get('/list', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const referrals = await referralService.listReferrals(req.authUser!.id);
      res.json({ success: true, referrals });
    } catch (err) {
      next(err);
    }
  });

  router.post('/verify', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const result = await referralService.verifyReferralsForUser(req.authUser!.id);
      res.json({ success: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
