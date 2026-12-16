import { Router } from 'express';
import { Repository } from '../database/repository.js';
import { buildOpenApiSpec } from '../docs/openapi.js';
import { createAdminModule } from '../modules/admin/index.js';
import { createAuthModule } from '../modules/auth/index.js';
import { createDepositsModule } from '../modules/deposits/index.js';
import { createEnergyModule } from '../modules/energy/index.js';
import { createMiningModule } from '../modules/mining/index.js';
import { createNotificationsModule } from '../modules/notifications/index.js';
import { createReferralsModule } from '../modules/referrals/index.js';
import { createRocketsModule } from '../modules/rockets/index.js';
import { createTokensModule } from '../modules/tokens/index.js';
import { createTransactionsModule } from '../modules/transactions/index.js';
import { createUsersModule } from '../modules/users/index.js';
import { createWalletModule } from '../modules/wallet/index.js';
import { AdminService } from '../services/admin.service.js';
import { ChainVerifierRegistry } from '../services/blockchain/index.js';
import { DepositService } from '../services/deposit.service.js';
import { ReferralService } from '../services/referral.service.js';
import { RocketService } from '../services/rocket.service.js';
import { WalletService } from '../services/wallet.service.js';
import { WithdrawalService } from '../services/withdrawal.service.js';
import { createFrontendCompatRouter } from './frontendCompat.js';

export function createRootRouter(
  repo: Repository,
  options?: { verifiers?: ChainVerifierRegistry },
): Router {
  const root = Router();
  const verifiers = options?.verifiers ?? new ChainVerifierRegistry();

  const rocketService = new RocketService(repo, verifiers);
  const walletService = new WalletService(repo);
  const depositService = new DepositService(repo, verifiers);
  const withdrawalService = new WithdrawalService(repo);
  const referralService = new ReferralService(repo);
  const adminService = new AdminService(repo);

  const v1 = Router();
  v1.get('/openapi.json', (_req, res) => {
    res.json(buildOpenApiSpec());
  });
  v1.get('/docs', (_req, res) => {
    res.type('html').send(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>MUSK LABS API Docs</title>
    <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
    <script>SwaggerUIBundle({ url: '/api/v1/openapi.json', dom_id: '#swagger-ui' });</script>
  </body>
</html>`);
  });

  v1.use('/auth', createAuthModule(repo));
  v1.use('/users', createUsersModule(repo));
  v1.use('/mining', createMiningModule(repo));
  v1.use('/energy', createEnergyModule(repo));
  v1.use('/rockets', createRocketsModule(repo, rocketService));
  v1.use('/wallet', createWalletModule(repo, walletService));
  v1.use('/tokens', createTokensModule(repo, walletService));
  v1.use('/deposits', createDepositsModule(repo, depositService));
  v1.use('/withdrawals', createWithdrawalsModuleCompat(repo, withdrawalService));
  v1.use('/referrals', createReferralsModule(repo, referralService));
  v1.use('/transactions', createTransactionsModule(repo));
  v1.use('/admin', createAdminModule(repo, adminService, withdrawalService));
  v1.use('/notifications', createNotificationsModule());

  root.use('/api/v1', v1);
  root.use(
    '/api',
    createFrontendCompatRouter(repo, {
      rocketService,
      walletService,
      depositService,
      withdrawalService,
      referralService,
    }),
  );

  return root;
}

import { createWithdrawalsModule as createWithdrawalsModuleCompat } from '../modules/withdrawals/index.js';
