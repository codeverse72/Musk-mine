import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { Repository } from '../../database/repository.js';
import { AuthenticatedRequest, createAuthenticateMiddleware } from '../../middleware/authenticate.js';
import { authRateLimiter } from '../../middleware/rateLimiter.js';
import { validateBody } from '../../middleware/validateRequest.js';
import {
  authenticateWithTelegramInitData,
  revokeUserSessionToken,
} from '../../services/telegram.service.js';

const TelegramAuthSchema = z.object({
  initData: z.string().min(10, 'initData is required'),
});

export function createAuthModule(repo: Repository): Router {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(repo, { allowBlocked: true });

  router.post(
    '/telegram',
    authRateLimiter,
    validateBody(TelegramAuthSchema),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await authenticateWithTelegramInitData(repo, req.body.initData, {
          ipAddress: req.ip,
          userAgent: req.get('user-agent') ?? undefined,
        });

        res.status(result.isNewUser ? 201 : 200).json({
          success: true,
          token: result.token,
          expiresAt: result.expiresAt.toISOString(),
          isNewUser: result.isNewUser,
          user: {
            id: result.user.id,
            telegramId: result.user.telegramId,
            username: result.user.username ? `@${result.user.username.replace(/^@/, '')}` : null,
            firstName: result.user.firstName,
            lastName: result.user.lastName,
            photoUrl: result.user.photoUrl,
            level: result.user.level,
            accountStatus: result.user.accountStatus,
            referralCode: result.user.referralCode,
            withdrawalUnlocked: result.user.withdrawalUnlocked,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/session', authenticate, (req: AuthenticatedRequest, res: Response) => {
    res.json({
      success: true,
      user: req.authUser,
    });
  });

  router.post('/logout', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (req.authToken) {
        await revokeUserSessionToken(repo, req.authToken);
      }
      res.json({ success: true, message: 'Session revoked' });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
