import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Repository } from '../database/repository.js';
import { findOrCreateTelegramUserInTx, UserJwtPayload } from '../services/telegram.service.js';
import { UserRecord } from '../types/domain.js';
import { sha256Hex, verifyTelegramInitData } from '../utils/crypto.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

export interface AuthenticatedRequest extends Request {
  authUser?: UserRecord;
  authToken?: string;
}

export function createAuthenticateMiddleware(repo: Repository, options?: { allowBlocked?: boolean }) {
  return async (req: AuthenticatedRequest, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const authHeader = req.headers.authorization;
      const initDataHeader = req.headers['x-telegram-init-data'];

      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.slice(7).trim();
        let decoded: UserJwtPayload;
        try {
          decoded = jwt.verify(token, env.JWT_SECRET) as UserJwtPayload;
        } catch {
          throw new UnauthorizedError('Invalid or expired session token', 'SESSION_INVALID');
        }

        if (decoded.type !== 'user' || !decoded.sub) {
          throw new UnauthorizedError('Invalid user session', 'SESSION_INVALID');
        }

        const user = await repo.read(async (tx) => {
          const session = await tx.findUserSessionByTokenHash(sha256Hex(token));
          const now = await tx.now();
          if (!session || session.revokedAt || session.expiresAt <= now) {
            throw new UnauthorizedError('Session has expired or been revoked', 'SESSION_REVOKED');
          }
          const found = await tx.findUserById(decoded.sub);
          if (!found) {
            throw new UnauthorizedError('User account not found', 'USER_NOT_FOUND');
          }
          return found;
        });

        if (!options?.allowBlocked && user.accountStatus === 'BLOCKED') {
          throw new ForbiddenError('Account is blocked', 'ACCOUNT_BLOCKED');
        }

        req.authUser = user;
        req.authToken = token;
        next();
        return;
      }

      // Compatibility auth via cryptographically signed Telegram initData header
      if (typeof initDataHeader === 'string' && initDataHeader.trim().length > 0) {
        let verified;
        try {
          verified = verifyTelegramInitData(
            initDataHeader.trim(),
            env.BOT_TOKEN,
            env.TELEGRAM_INIT_DATA_MAX_AGE_SECONDS,
          );
        } catch (err) {
          throw new UnauthorizedError(
            err instanceof Error ? err.message : 'Invalid Telegram initData',
            'INVALID_TELEGRAM_AUTH',
          );
        }

        const user = await repo.withTransaction(async (tx) => {
          const result = await findOrCreateTelegramUserInTx(tx, verified.user, verified.startParam);
          return result.user;
        });

        if (!options?.allowBlocked && user.accountStatus === 'BLOCKED') {
          throw new ForbiddenError('Account is blocked', 'ACCOUNT_BLOCKED');
        }

        req.authUser = user;
        next();
        return;
      }

      throw new UnauthorizedError('Authentication required (Bearer token or X-Telegram-Init-Data)');
    } catch (err) {
      next(err);
    }
  };
}
