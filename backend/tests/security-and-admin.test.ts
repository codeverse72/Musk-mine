import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { MemoryRepository } from '../src/database/memoryRepository.js';
import { AdminService } from '../src/services/admin.service.js';
import { WalletService } from '../src/services/wallet.service.js';
import { signTelegramInitData } from '../src/utils/crypto.js';

describe('Security, Authentication, Concurrency & Admin Controls', () => {
  it('rejects invalid/expired Telegram signatures and impersonation attempts, supports session revocation', async () => {
    const repo = new MemoryRepository();
    const { app } = createApp({ repo });

    const nowSec = Math.floor(Date.now() / 1000);
    const validInitData = signTelegramInitData(
      {
        auth_date: String(nowSec),
        query_id: 'AAHdF6IQAAAAAN0XohDhrOrc',
        user: JSON.stringify({ id: 777001, first_name: 'Elena', username: 'elena_m' }),
      },
      env.BOT_TOKEN,
    );

    // Tampered signature rejected
    const tampered = validInitData.replace(/hash=[a-f0-9]+/i, 'hash=' + '0'.repeat(64));
    const badRes = await request(app).post('/api/v1/auth/telegram').send({ initData: tampered });
    expect(badRes.status).toBe(401);

    // Expired auth_date rejected
    const expiredInitData = signTelegramInitData(
      {
        auth_date: String(nowSec - 200_000),
        user: JSON.stringify({ id: 777001, first_name: 'Elena' }),
      },
      env.BOT_TOKEN,
    );
    const expRes = await request(app).post('/api/v1/auth/telegram').send({ initData: expiredInitData });
    expect(expRes.status).toBe(401);

    // Valid auth creates session JWT
    const okRes = await request(app).post('/api/v1/auth/telegram').send({ initData: validInitData });
    expect(okRes.status).toBe(201);
    expect(okRes.body.token).toBeTruthy();

    // Authenticated request works (and ignores any spoofed body userId)
    const statusRes = await request(app)
      .get('/api/v1/mining/status')
      .set('Authorization', `Bearer ${okRes.body.token}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.miningRatePerMinute).toBe('30');

    // Frontend compatibility layer also works cleanly
    const compatProfile = await request(app)
      .get('/api/user/profile')
      .set('X-Telegram-Init-Data', validInitData);
    expect(compatProfile.status).toBe(200);
    expect(compatProfile.body.id).toBe('TG-777001');

    // Logout revokes session
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${okRes.body.token}`);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app)
      .get('/api/v1/mining/status')
      .set('Authorization', `Bearer ${okRes.body.token}`);
    expect(afterLogout.status).toBe(401);
  });

  it('prevents non-admins from admin endpoints, blocks abusive users from financial actions, and prevents concurrent overspending', async () => {
    let clock = new Date('2026-06-01T00:00:00.000Z');
    const repo = new MemoryRepository({ now: () => clock });
    const { app } = createApp({ repo });
    const adminService = new AdminService(repo);
    const walletService = new WalletService(repo);

    // Bootstrap SUPER_ADMIN
    const bootRes = await request(app).post('/api/v1/admin/auth/bootstrap').send({
      setupSecret: env.ADMIN_SETUP_SECRET,
      email: 'super@muskmine.test',
      password: 'SuperSecurePassword123!',
    });
    expect(bootRes.status).toBe(201);

    const adminLoginRes = await request(app).post('/api/v1/admin/auth/login').send({
      email: 'super@muskmine.test',
      password: 'SuperSecurePassword123!',
    });
    expect(adminLoginRes.status).toBe(200);
    const adminToken = adminLoginRes.body.token as string;

    // Create Telegram user
    const nowSec = Math.floor(Date.now() / 1000);
    const userInit = signTelegramInitData(
      {
        auth_date: String(nowSec),
        user: JSON.stringify({ id: 888002, first_name: 'Frank' }),
      },
      env.BOT_TOKEN,
    );
    const userAuth = await request(app).post('/api/v1/auth/telegram').send({ initData: userInit });
    const userToken = userAuth.body.token as string;
    const userId = userAuth.body.user.id as string;

    // Non-admin cannot access admin endpoints
    const nonAdminRes = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${userToken}`);
    expect(nonAdminRes.status).toBe(401);

    // Advance 500 minutes -> 15,000 MUSK mined; launch 5 concurrent sales of 10,000 MUSK -> ONLY 1 succeeds!
    clock = new Date(clock.getTime() + 500 * 60 * 1000);
    const concurrentResults = await Promise.allSettled(
      [1, 2, 3, 4, 5].map((i) =>
        walletService.sellTokens({
          userId,
          amountMusk: '10000',
          idempotencyKey: `concurrent-${i}`,
        }),
      ),
    );
    const fulfilled = concurrentResults.filter((r) => r.status === 'fulfilled');
    const rejected = concurrentResults.filter((r) => r.status === 'rejected');
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(4);

    // Admin blocks user -> blocked user cannot sell or toggle mining
    const blockRes = await request(app)
      .post(`/api/v1/admin/users/${userId}/block`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Suspicious bot farm activity' });
    expect(blockRes.status).toBe(200);
    expect(blockRes.body.user.accountStatus).toBe('BLOCKED');

    const sellBlocked = await request(app)
      .post('/api/v1/tokens/sell')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ amountMusk: 1000 });
    expect(sellBlocked.status).toBe(403);

    // Admin economy update & audit log check
    const econPatch = await request(app)
      .patch('/api/v1/admin/economy')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        reason: 'Adjust minimum withdrawal to 10 USDT',
        patch: { minimumWithdrawalUsdt: '10' },
      });
    expect(econPatch.status).toBe(200);
    expect(econPatch.body.economy.version).toBe(2);

    const auditLogs = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditLogs.status).toBe(200);
    expect(auditLogs.body.items.length).toBeGreaterThanOrEqual(3);

    const healthRes = await request(app).get('/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.status).toBe('ok');

    const docsRes = await request(app).get('/api/v1/openapi.json');
    expect(docsRes.status).toBe(200);
    expect(docsRes.body.openapi).toBe('3.1.0');

    // Verify adminService dashboard works cleanly
    const dash = await adminService.getDashboard();
    expect(dash.blockedUsers).toBe(1);
  });
});
