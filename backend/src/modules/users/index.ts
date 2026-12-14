import { NextFunction, Response, Router } from 'express';
import { Repository } from '../../database/repository.js';
import { AuthenticatedRequest, createAuthenticateMiddleware } from '../../middleware/authenticate.js';
import { settleMiningInTx } from '../../services/mining.service.js';
import { UserRecord } from '../../types/domain.js';

export function formatFrontendUserProfile(user: UserRecord) {
  const displayName = [user.firstName, user.lastName].filter(Boolean).join(' ') || 'Miner';
  const username = user.username
    ? `@${user.username.replace(/^@/, '')}`
    : `@tg_${user.telegramId}`;

  return {
    id: `TG-${user.telegramId}`,
    internalId: user.id,
    telegramId: user.telegramId,
    username,
    displayName,
    avatarUrl: user.photoUrl ?? undefined,
    level: user.level,
    accountStatus: user.accountStatus,
    joinedAt: user.createdAt.toISOString(),
    isTelegramEnvironment: true,
  };
}

export function createUsersModule(repo: Repository): Router {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(repo, { allowBlocked: true });

  router.get('/me', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const result = await repo.withTransaction(async (tx) => {
        const settled = await settleMiningInTx(tx, req.authUser!.id, 'profile_fetch');
        const usd = await tx.getUsdAccount(req.authUser!.id);
        return { settled, usd };
      });

      res.json({
        success: true,
        profile: formatFrontendUserProfile(result.settled.user),
        balances: {
          totalMusk: result.settled.tokens.totalMinedMusk,
          availableMusk: result.settled.tokens.availableMusk,
          walletBalanceUsd: result.usd?.walletBalanceUsd ?? '0',
          withdrawableBalanceUsd: result.usd?.withdrawableBalanceUsd ?? '0',
        },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
