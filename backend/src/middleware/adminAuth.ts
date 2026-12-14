import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Repository } from '../database/repository.js';
import { AdminRole, AdminUserRecord } from '../types/domain.js';
import { sha256Hex } from '../utils/crypto.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

export interface AdminJwtPayload {
  sub: string;
  role: AdminRole;
  type: 'admin';
  jti: string;
}

export interface AdminRequest extends Request {
  adminUser?: AdminUserRecord;
  adminToken?: string;
}

export function createAdminAuthMiddleware(repo: Repository, allowedRoles?: AdminRole[]) {
  return async (req: AdminRequest, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw new UnauthorizedError('Admin authentication required', 'ADMIN_AUTH_REQUIRED');
      }

      const token = authHeader.slice(7).trim();
      let decoded: AdminJwtPayload;
      try {
        decoded = jwt.verify(token, env.ADMIN_JWT_SECRET) as AdminJwtPayload;
      } catch {
        throw new UnauthorizedError('Invalid or expired admin session', 'ADMIN_SESSION_INVALID');
      }

      if (decoded.type !== 'admin' || !decoded.sub) {
        throw new UnauthorizedError('Invalid admin token', 'ADMIN_SESSION_INVALID');
      }

      const admin = await repo.read(async (tx) => {
        const session = await tx.findAdminSessionByTokenHash(sha256Hex(token));
        const now = await tx.now();
        if (!session || session.revokedAt || session.expiresAt <= now) {
          throw new UnauthorizedError('Admin session expired or revoked', 'ADMIN_SESSION_REVOKED');
        }
        const found = await tx.findAdminById(decoded.sub);
        if (!found || !found.isActive) {
          throw new UnauthorizedError('Admin account inactive or missing', 'ADMIN_INACTIVE');
        }
        return found;
      });

      if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(admin.role)) {
        throw new ForbiddenError('Insufficient admin role permissions', 'ADMIN_ROLE_FORBIDDEN');
      }

      req.adminUser = admin;
      req.adminToken = token;
      next();
    } catch (err) {
      next(err);
    }
  };
}
