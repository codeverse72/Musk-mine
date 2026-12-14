import { describe, expect, it } from 'vitest';
import { MemoryRepository } from '../src/database/memoryRepository.js';
import { ChainPaymentVerificationResult, ChainPaymentVerifier, ChainVerifierRegistry } from '../src/services/blockchain/index.js';
import { settleMiningInTx } from '../src/services/mining.service.js';
import { RocketService } from '../src/services/rocket.service.js';
import { findOrCreateTelegramUserInTx } from '../src/services/telegram.service.js';
import { WalletService } from '../src/services/wallet.service.js';
import { D } from '../src/utils/decimal.js';

class StubVerifier implements ChainPaymentVerifier {
  public readonly networkId = 'ton';
  public nextResult: ChainPaymentVerificationResult = {
    available: true,
    verified: true,
    status: 'CONFIRMED',
    actualAmountUsdt: '1.99',
    senderAddress: 'UQSender',
    confirmations: 5,
  };
  public isConfigured() {
    return true;
  }
  public async verifyTransfer() {
    return this.nextResult;
  }
}

describe('Rocket Purchases & Wallet Token Selling', () => {
  it('prevents unpaid rocket activation, confirms paid rocket without stacking multipliers, and enforces idempotency', async () => {
    let clock = new Date('2026-06-01T00:00:00.000Z');
    const repo = new MemoryRepository({ now: () => clock });
    const stubTon = new StubVerifier();
    // Temporarily configure env treasury for test
    const { env } = await import('../src/config/env.js');
    env.TREASURY_TON_ADDRESS = 'UQTestTreasury';

    const verifiers = new ChainVerifierRegistry([stubTon]);
    const rocketService = new RocketService(repo, verifiers);

    const { user } = await repo.withTransaction((tx) =>
      findOrCreateTelegramUserInTx(tx, { id: 202, first_name: 'Bob', username: 'bob' }),
    );

    // 1. Unconfirmed/Pending USDT payment must NOT activate rocket
    stubTon.nextResult = {
      available: true,
      verified: false,
      status: 'PENDING_CONFIRMATIONS',
      confirmations: 1,
      reason: 'Waiting for confirmations',
    };

    const pendingRes = await rocketService.purchaseRocket({
      userId: user.id,
      rocketId: 'falcon-x',
      paymentMethod: 'usdt',
      networkId: 'ton',
      txHash: '0xpendingtx1234567890abcdef',
      idempotencyKey: 'idem-pending-1',
    });
    expect(pendingRes.purchase.status).toBe('Pending');
    expect(pendingRes.settled.activeRocket.id).toBe('falcon-starter');

    // 2. Confirmed USDT payment activates Falcon X and preserves ownership history without stacking multipliers
    clock = new Date(clock.getTime() + 10 * 60 * 1000); // 10 min under Falcon Starter = 300 MUSK
    stubTon.nextResult = {
      available: true,
      verified: true,
      status: 'CONFIRMED',
      actualAmountUsdt: '1.99',
      senderAddress: 'UQSender',
      confirmations: 5,
    };

    const paidRes = await rocketService.purchaseRocket({
      userId: user.id,
      rocketId: 'falcon-x',
      paymentMethod: 'usdt',
      networkId: 'ton',
      txHash: '0xconfirmedtx1234567890abcd',
      idempotencyKey: 'idem-paid-1',
    });
    expect(paidRes.purchase.status).toBe('Confirmed');
    expect(paidRes.settled.activeRocket.id).toBe('falcon-x');
    expect(paidRes.settled.session.currentMiningRatePerMin).toBe('45'); // 30 * 1.5 (NOT 30 * (1 + 1.5))
    expect(paidRes.settled.session.currentPowerKw).toBe('1500000');
    expect(D(paidRes.settled.tokens.availableMusk).toString()).toBe('300');

    // Duplicate idempotency key does not double-process or error
    const dupRes = await rocketService.purchaseRocket({
      userId: user.id,
      rocketId: 'falcon-x',
      paymentMethod: 'usdt',
      networkId: 'ton',
      txHash: '0xconfirmedtx1234567890abcd',
      idempotencyKey: 'idem-paid-1',
    });
    expect(dupRes.purchase.id).toBe(paidRes.purchase.id);

    const owned = await rocketService.listOwnedRockets(user.id);
    expect(owned.map((r) => r.id).sort()).toEqual(['falcon-starter', 'falcon-x']);

    // Advance 10 min under Falcon X (45/min = +450 MUSK -> total 750 MUSK)
    clock = new Date(clock.getTime() + 10 * 60 * 1000);
    const afterFalconX = await repo.withTransaction((tx) => settleMiningInTx(tx, user.id, 'check'));
    expect(D(afterFalconX.tokens.availableMusk).toString()).toBe('750');
  });

  it('sells MUSK tokens atomically, prevents overselling/duplicates, and writes immutable ledger entries', async () => {
    let clock = new Date('2026-06-01T00:00:00.000Z');
    const repo = new MemoryRepository({ now: () => clock });
    const walletService = new WalletService(repo);

    const { user } = await repo.withTransaction((tx) =>
      findOrCreateTelegramUserInTx(tx, { id: 303, first_name: 'Carol' }),
    );

    // Mine for 1,000 minutes (~16.666h) -> 30,000 MUSK
    clock = new Date(clock.getTime() + 1000 * 60 * 1000);

    // Oversell attempt fails
    await expect(
      walletService.sellTokens({ userId: user.id, amountMusk: '50000', idempotencyKey: 'sell-over' }),
    ).rejects.toThrow(/Insufficient MUSK balance/);

    // Valid sale: 10,000 MUSK = $1.00
    const sale = await walletService.sellTokens({
      userId: user.id,
      amountMusk: '10000',
      idempotencyKey: 'sell-10k',
    });
    expect(sale.soldMusk).toBe('10000');
    expect(sale.creditedUsd).toBe('1');
    expect(sale.availableMuskAfter).toBe('20000');
    expect(sale.walletBalanceUsdAfter).toBe('1');

    // Duplicate sale with same idempotency key returns same result without double crediting
    const dupSale = await walletService.sellTokens({
      userId: user.id,
      amountMusk: '10000',
      idempotencyKey: 'sell-10k',
    });
    expect(dupSale.transactionId).toBe(sale.transactionId);

    const balance = await walletService.getWalletBalance(user.id);
    expect(balance.usd.walletBalance).toBe('1');
    expect(balance.musk.available).toBe('20000');

    const txHistory = await walletService.listTransactions(user.id);
    const saleEntries = txHistory.ledgerEntries.filter((e) => e.transactionType === 'TOKEN_SALE');
    expect(saleEntries.length).toBe(2); // 1 MUSK DEBIT + 1 USD CREDIT
  });
});
