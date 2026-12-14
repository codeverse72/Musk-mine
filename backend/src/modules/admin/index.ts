import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { Repository } from '../../database/repository.js';
import { AdminRequest, createAdminAuthMiddleware } from '../../middleware/adminAuth.js';
import { authRateLimiter } from '../../middleware/rateLimiter.js';
import { validateBody, validateQuery } from '../../middleware/validateRequest.js';
import { AdminService } from '../../services/admin.service.js';
import { WithdrawalService } from '../../services/withdrawal.service.js';
import { runFinancialReconciliation } from '../../jobs/reconciliation.js';

const BootstrapSchema = z.object({
  setupSecret: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(12),
  enableTotp: z.boolean().optional(),
});

const AdminLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  totpCode: z.string().optional(),
});

const ReasonSchema = z.object({
  reason: z.string().min(3).max(500),
});

const ApproveWithdrawalSchema = z.object({
  txReference: z.string().min(6).max(200),
  reason: z.string().min(3).max(500),
});

const EconomyPatchSchema = z.object({
  reason: z.string().min(3).max(500),
  patch: z.object({
    energyRegenerationKwhPerHour: z.string().optional(),
    minimumTokenSaleMusk: z.string().optional(),
    minimumWithdrawalUsdt: z.string().optional(),
    withdrawalFeeUsdt: z.string().optional(),
    minimumDepositUsdt: z.string().optional(),
    dailyTokenIssuanceLimit: z.string().optional(),
    maxOutstandingLiabilityUsd: z.string().optional(),
    perUserDailyMiningLimit: z.string().optional(),
    rewardReserveUsd: z.string().optional(),
    globalMiningPaused: z.boolean().optional(),
    emergencyWithdrawalPaused: z.boolean().optional(),
    rocketPurchasePaused: z.boolean().optional(),
  }),
});

const AdjustUsdSchema = z.object({
  direction: z.enum(['CREDIT', 'DEBIT']),
  amountUsd: z.union([z.number().positive(), z.string().regex(/^\d+(\.\d+)?$/)]),
  reason: z.string().min(3).max(500),
});

const PaginationSchema = z.object({
  search: z.string().optional(),
  status: z.string().optional(),
  userId: z.string().optional(),
  transactionType: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export function createAdminModule(
  repo: Repository,
  adminService: AdminService,
  withdrawalService: WithdrawalService,
): Router {
  const router = Router();
  const anyAdmin = createAdminAuthMiddleware(repo);
  const financeOrSuper = createAdminAuthMiddleware(repo, ['SUPER_ADMIN', 'ADMIN', 'FINANCE']);
  const modOrHigher = createAdminAuthMiddleware(repo, ['SUPER_ADMIN', 'ADMIN', 'MODERATOR']);
  const superOrAdmin = createAdminAuthMiddleware(repo, ['SUPER_ADMIN', 'ADMIN']);

  router.post(
    '/auth/bootstrap',
    authRateLimiter,
    validateBody(BootstrapSchema),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await adminService.bootstrapSuperAdmin(req.body);
        res.status(201).json({ success: true, admin: result });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/auth/login',
    authRateLimiter,
    validateBody(AdminLoginSchema),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await adminService.login({
          ...req.body,
          ipAddress: req.ip,
        });
        res.json({ success: true, ...result });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/dashboard', anyAdmin, async (_req: AdminRequest, res: Response, next: NextFunction) => {
    try {
      const metrics = await adminService.getDashboard();
      res.json({ success: true, metrics });
    } catch (err) {
      next(err);
    }
  });

  router.get('/analytics', anyAdmin, async (_req: AdminRequest, res: Response, next: NextFunction) => {
    try {
      const [metrics, reconciliation] = await Promise.all([
        adminService.getDashboard(),
        runFinancialReconciliation(repo),
      ]);
      res.json({ success: true, metrics, reconciliation });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/users',
    anyAdmin,
    validateQuery(PaginationSchema),
    async (req: AdminRequest, res: Response, next: NextFunction) => {
      try {
        const { search, status, limit, offset } = req.query as unknown as z.infer<typeof PaginationSchema>;
        const data = await adminService.listUsers({ search, status, limit, offset });
        res.json({ success: true, ...data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/users/:id', anyAdmin, async (req: AdminRequest, res: Response, next: NextFunction) => {
    try {
      const details = await adminService.getUserDetails(String(req.params.id));
      res.json({ success: true, ...details });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/users/:id/block',
    modOrHigher,
    validateBody(ReasonSchema),
    async (req: AdminRequest, res: Response, next: NextFunction) => {
      try {
        const user = await adminService.blockUser({
          userId: String(req.params.id),
          admin: req.adminUser!,
          reason: req.body.reason,
        });
        res.json({ success: true, user });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/users/:id/unblock',
    modOrHigher,
    validateBody(ReasonSchema),
    async (req: AdminRequest, res: Response, next: NextFunction) => {
      try {
        const user = await adminService.unblockUser({
          userId: String(req.params.id),
          admin: req.adminUser!,
          reason: req.body.reason,
        });
        res.json({ success: true, user });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/users/:id/adjust-usd',
    financeOrSuper,
    validateBody(AdjustUsdSchema),
    async (req: AdminRequest, res: Response, next: NextFunction) => {
      try {
        const usdAccount = await adminService.adjustUserUsdBalance({
          userId: String(req.params.id),
          admin: req.adminUser!,
          direction: req.body.direction,
          amountUsd: req.body.amountUsd,
          reason: req.body.reason,
        });
        res.json({ success: true, usdAccount });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/withdrawals',
    anyAdmin,
    validateQuery(PaginationSchema),
    async (req: AdminRequest, res: Response, next: NextFunction) => {
      try {
        const { status, limit, offset } = req.query as unknown as z.infer<typeof PaginationSchema>;
        const data = await adminService.listWithdrawals({ status, limit, offset });
        res.json({ success: true, ...data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/withdrawals/:id/approve',
    financeOrSuper,
    validateBody(ApproveWithdrawalSchema),
    async (req: AdminRequest, res: Response, next: NextFunction) => {
      try {
        const withdrawal = await withdrawalService.approveAndCompleteWithdrawal({
          withdrawalId: String(req.params.id),
          admin: req.adminUser!,
          txReference: req.body.txReference,
          reason: req.body.reason,
        });
        res.json({ success: true, withdrawal });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/withdrawals/:id/reject',
    financeOrSuper,
    validateBody(ReasonSchema),
    async (req: AdminRequest, res: Response, next: NextFunction) => {
      try {
        const withdrawal = await withdrawalService.rejectWithdrawal({
          withdrawalId: String(req.params.id),
          admin: req.adminUser!,
          reason: req.body.reason,
        });
        res.json({ success: true, withdrawal });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/deposits',
    anyAdmin,
    validateQuery(PaginationSchema),
    async (req: AdminRequest, res: Response, next: NextFunction) => {
      try {
        const { status, limit, offset } = req.query as unknown as z.infer<typeof PaginationSchema>;
        const data = await adminService.listDeposits({ status, limit, offset });
        res.json({ success: true, ...data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/transactions',
    anyAdmin,
    validateQuery(PaginationSchema),
    async (req: AdminRequest, res: Response, next: NextFunction) => {
      try {
        const { userId, transactionType, limit, offset } = req.query as unknown as z.infer<typeof PaginationSchema>;
        const data = await adminService.listTransactions({ userId, transactionType, limit, offset });
        res.json({ success: true, ...data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/economy', anyAdmin, async (_req: AdminRequest, res: Response, next: NextFunction) => {
    try {
      const economy = await adminService.getEconomy();
      res.json({ success: true, economy });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/economy',
    superOrAdmin,
    validateBody(EconomyPatchSchema),
    async (req: AdminRequest, res: Response, next: NextFunction) => {
      try {
        const economy = await adminService.updateEconomy({
          admin: req.adminUser!,
          reason: req.body.reason,
          patch: req.body.patch,
        });
        res.json({ success: true, economy });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/audit-logs',
    anyAdmin,
    validateQuery(PaginationSchema),
    async (req: AdminRequest, res: Response, next: NextFunction) => {
      try {
        const { limit, offset } = req.query as unknown as z.infer<typeof PaginationSchema>;
        const data = await adminService.listAuditLogs(limit, offset);
        res.json({ success: true, ...data });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
