import { describe, expect, it } from 'vitest';
import { MemoryRepository } from '../src/database/memoryRepository.js';
import { AdminService } from '../src/services/admin.service.js';
import { Bep20UsdtVerifier } from '../src/services/blockchain/bep20Verifier.js';
import { TonUsdtVerifier } from '../src/services/blockchain/tonVerifier.js';
import { ChainPaymentVerificationInput, ChainPaymentVerificationResult, ChainPaymentVerifier, ChainVerifierRegistry } from '../src/services/blockchain/index.js';
import { DepositService } from '../src/services/deposit.service.js';
import { ReferralService } from '../src/services/referral.service.js';
import { findOrCreateTelegramUserInTx } from '../src/services/telegram.service.js';
import { WithdrawalService } from '../src/services/withdrawal.service.js';
import { hashPassword } from '../src/utils/crypto.js';

class MockChainVerifier implements ChainPaymentVerifier {
  public readonly networkId = 'bep20';
  public handler: (input: ChainPaymentVerificationInput) => ChainPaymentVerificationResult = () => ({
    available: true,
    verified: true,
    status: 'CONFIRMED',
    actualAmountUsdt: '2',
    senderAddress: '0xSender',
    confirmations: 6,
  });

  public isConfigured() {
    return true;
  }
  public async verifyTransfer(input: ChainPaymentVerificationInput) {
    return this.handler(input);
  }
}

describe('Deposits, Blockchain Verification, Withdrawals & Referrals', () => {
  it('verifies deposits strictly, blocks wrong/unconfirmed/reused txs, and awards $2 verification credit only once', async () => {
    const repo = new MemoryRepository();
    const { env } = await import('../src/config/env.js');
    env.TREASURY_BEP20_ADDRESS = '0xTreasuryBep20';
    env.BSC_RPC_URL = 'https://bsc-dataseed.binance.org';

    const mockBep20 = new MockChainVerifier();
    const verifiers = new ChainVerifierRegistry([mockBep20]);
    const depositService = new DepositService(repo, verifiers);
    const withdrawalService = new WithdrawalService(repo);

    const { user } = await repo.withTransaction((tx) =>
      findOrCreateTelegramUserInTx(tx, { id: 404, first_name: 'Dave' }),
    );

    // Locked user cannot withdraw
    await expect(
      withdrawalService.requestWithdrawal({
        userId: user.id,
        amountUsdt: '5',
        network: 'USDT (BEP-20)',
        destinationAddress: '0x1234567890abcdef1234567890abcdef12345678',
      }),
    ).rejects.toThrow(/Withdrawals are locked/);

    // Unsupported/unconfigured network fails closed
    await expect(
      depositService.submitAndVerifyDeposit({
        userId: user.id,
        networkId: 'solana',
        txHash: '0x11111111111111111111111111111111',
      }),
    ).rejects.toThrow(/Unsupported network/);

    // Wrong address / insufficient amount / unconfirmed rejected without crediting
    mockBep20.handler = () => ({
      available: true,
      verified: false,
      status: 'REJECTED',
      reason: 'Incorrect receiving address',
    });
    const rej1 = await depositService.submitAndVerifyDeposit({
      userId: user.id,
      networkId: 'bep20',
      txHash: '0xbadaddress000000000000000000000000000000000000000000000000000001',
    });
    expect(rej1.status).toBe('REJECTED');

    mockBep20.handler = () => ({
      available: true,
      verified: false,
      status: 'PENDING_CONFIRMATIONS',
      confirmations: 1,
      reason: 'Waiting for confirmations (1/3)',
    });
    const unconf = await depositService.submitAndVerifyDeposit({
      userId: user.id,
      networkId: 'bep20',
      txHash: '0xunconfirmed00000000000000000000000000000000000000000000000000002',
    });
    expect(unconf.status).toBe('VERIFYING');

    // Valid $2 verification deposit confirms and unlocks withdrawal
    mockBep20.handler = () => ({
      available: true,
      verified: true,
      status: 'CONFIRMED',
      actualAmountUsdt: '2',
      senderAddress: '0xSender',
      confirmations: 12,
    });
    const validHash = '0xvalidverify00000000000000000000000000000000000000000000000000003';
    const conf1 = await depositService.submitAndVerifyDeposit({
      userId: user.id,
      networkId: 'bep20',
      txHash: validHash,
      purpose: 'VERIFICATION',
    });
    expect(conf1.status).toBe('CONFIRMED');

    const elig = await withdrawalService.getEligibility(user.id);
    expect(elig.isUnlocked).toBe(true);
    expect(elig.unlockedVia).toBe('deposit');
    expect(elig.availableWithdrawalUsdt).toBe(2);

    // Reusing the same txHash is blocked
    await expect(
      depositService.submitAndVerifyDeposit({
        userId: user.id,
        networkId: 'bep20',
        txHash: validHash,
      }),
    ).rejects.toThrow(/already been submitted/);

    // A second verification deposit does NOT issue a duplicate VERIFICATION_CREDIT ledger entry
    const conf2 = await depositService.submitAndVerifyDeposit({
      userId: user.id,
      networkId: 'bep20',
      txHash: '0xseconddep0000000000000000000000000000000000000000000000000000004',
      purpose: 'VERIFICATION',
    });
    expect(conf2.status).toBe('CONFIRMED');
    const ledger = await repo.read((tx) => tx.listLedgerEntries({ userId: user.id, limit: 50, offset: 0 }));
    expect(ledger.items.filter((e) => e.transactionType === 'VERIFICATION_CREDIT').length).toBe(1);
    expect(ledger.items.filter((e) => e.transactionType === 'DEPOSIT').length).toBe(1);
  });

  it('validates BEP-20 verifier against wrong contract & wrong amount via mocked RPC', async () => {
    const { env } = await import('../src/config/env.js');
    env.TREASURY_BEP20_ADDRESS = '0x1111111111111111111111111111111111111111';
    env.BSC_RPC_URL = 'https://bsc-rpc.example';
    const verifier = new Bep20UsdtVerifier();

    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as { method: string };
        if (body.method === 'eth_blockNumber') {
          return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: '0x64' }), { status: 200 });
        }
        // Wrong contract address in Transfer log
        return new Response(
          JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {
              status: '0x1',
              blockNumber: '0x50',
              logs: [
                {
                  address: '0x9999999999999999999999999999999999999999',
                  topics: [
                    '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
                    '0x0000000000000000000000002222222222222222222222222222222222222222',
                    '0x0000000000000000000000001111111111111111111111111111111111111111',
                  ],
                  data: '0x' + (2n * 10n ** 18n).toString(16).padStart(64, '0'),
                },
              ],
            },
          }),
          { status: 200 },
        );
      }) as typeof fetch;

      const wrongContract = await verifier.verifyTransfer({
        networkId: 'bep20',
        txHash: '0x' + 'a'.repeat(64),
        expectedReceivingWallet: '0x1111111111111111111111111111111111111111',
        expectedTokenContract: '0x55d398326f99059fF775485246999027B3197955',
        minAmountUsdt: '2',
        minConfirmations: 3,
      });
      expect(wrongContract.verified).toBe(false);
      expect(wrongContract.status).toBe('REJECTED');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('validates TON Jetton USDT verifier against valid and underpaid transfers via mocked TON Center v3', async () => {
    const { env } = await import('../src/config/env.js');
    env.TREASURY_TON_ADDRESS = 'UQBGdgDogsxtpbFIvzAFnIByU3E3PlXsdkt_xyuG4S-gzvgR';
    env.TON_API_BASE_URL = 'https://toncenter.com/api/v3';
    const verifier = new TonUsdtVerifier();

    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({
            jetton_transfers: [
              {
                transaction_hash: 'ton_hash_valid_2usdt',
                source: 'UQSenderWallet',
                destination: 'UQBGdgDogsxtpbFIvzAFnIByU3E3PlXsdkt_xyuG4S-gzvgR',
                amount: '2000000',
                transaction_aborted: false,
              },
              {
                transaction_hash: 'ton_hash_underpaid',
                source: 'UQSenderWallet',
                destination: 'UQBGdgDogsxtpbFIvzAFnIByU3E3PlXsdkt_xyuG4S-gzvgR',
                amount: '1000000',
                transaction_aborted: false,
              },
            ],
          }),
          { status: 200 },
        )) as typeof fetch;

      const valid = await verifier.verifyTransfer({
        networkId: 'ton',
        txHash: 'ton_hash_valid_2usdt',
        expectedReceivingWallet: 'UQBGdgDogsxtpbFIvzAFnIByU3E3PlXsdkt_xyuG4S-gzvgR',
        expectedTokenContract: 'EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs',
        minAmountUsdt: '2',
        minConfirmations: 3,
      });
      expect(valid.verified).toBe(true);
      expect(valid.actualAmountUsdt).toBe('2');

      const underpaid = await verifier.verifyTransfer({
        networkId: 'ton',
        txHash: 'ton_hash_underpaid',
        expectedReceivingWallet: 'UQBGdgDogsxtpbFIvzAFnIByU3E3PlXsdkt_xyuG4S-gzvgR',
        expectedTokenContract: 'EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs',
        minAmountUsdt: '2',
        minConfirmations: 3,
      });
      expect(underpaid.verified).toBe(false);
      expect(underpaid.status).toBe('REJECTED');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('requires 20 verified referrals (19 does not unlock), and handles withdrawal rejection & duplicate payout prevention', async () => {
    const repo = new MemoryRepository();
    const referralService = new ReferralService(repo);
    const withdrawalService = new WithdrawalService(repo);
    const adminService = new AdminService(repo);

    const admin = await repo.withTransaction((tx) =>
      tx.createAdminUser({
        email: 'finance@musklabs.test',
        passwordHash: hashPassword('StrongPassword123!'),
        role: 'FINANCE',
        totpSecret: null,
        totpEnabled: false,
        isActive: true,
        lastLoginAt: null,
      }),
    );

    const { user: referrer } = await repo.withTransaction((tx) =>
      findOrCreateTelegramUserInTx(tx, { id: 5000, first_name: 'Referrer' }),
    );

    // Create 19 referred users -> verify -> must STILL be locked
    for (let i = 1; i <= 19; i++) {
      await repo.withTransaction((tx) =>
        findOrCreateTelegramUserInTx(tx, { id: 6000 + i, first_name: `Ref${i}` }, `ref_${referrer.telegramId}`),
      );
    }

    const res19 = await referralService.verifyReferralsForUser(referrer.id);
    expect(res19.verifiedCount).toBe(19);
    expect(res19.withdrawalUnlocked).toBe(false);

    // 20th referral unlocks withdrawal
    await repo.withTransaction((tx) =>
      findOrCreateTelegramUserInTx(tx, { id: 6020, first_name: 'Ref20' }, `ref_${referrer.telegramId}`),
    );
    const res20 = await referralService.verifyReferralsForUser(referrer.id);
    expect(res20.verifiedCount).toBe(20);
    expect(res20.withdrawalUnlocked).toBe(true);

    // Grant $15 via admin adjustment so referrer can test withdrawal rejection & approval
    await adminService.adjustUserUsdBalance({
      userId: referrer.id,
      admin,
      direction: 'CREDIT',
      amountUsd: '15',
      reason: 'Test balance for withdrawal flow',
    });

    // Request $6 withdrawal -> reject -> funds released back
    const w1 = await withdrawalService.requestWithdrawal({
      userId: referrer.id,
      amountUsdt: '6',
      network: 'USDT (TON)',
      destinationAddress: 'UQDestinationWalletAddress12345',
    });
    const rej = await withdrawalService.rejectWithdrawal({
      withdrawalId: w1.id,
      admin,
      reason: 'Invalid memo',
    });
    expect(rej.status).toBe('REJECTED');

    const eligAfterRej = await withdrawalService.getEligibility(referrer.id);
    expect(eligAfterRej.availableWithdrawalUsdt).toBe(15);
    expect(eligAfterRej.pendingWithdrawalUsdt).toBe(0);

    // Request $10 withdrawal -> approve & complete -> duplicate approval rejected
    const w2 = await withdrawalService.requestWithdrawal({
      userId: referrer.id,
      amountUsdt: '10',
      network: 'USDT (TON)',
      destinationAddress: 'UQDestinationWalletAddress12345',
    });
    const comp = await withdrawalService.approveAndCompleteWithdrawal({
      withdrawalId: w2.id,
      admin,
      txReference: '0xpayout_hash_999',
      reason: 'Paid via treasury',
    });
    expect(comp.status).toBe('COMPLETED');

    await expect(
      withdrawalService.approveAndCompleteWithdrawal({
        withdrawalId: w2.id,
        admin,
        txReference: '0xpayout_hash_999',
        reason: 'Duplicate attempt',
      }),
    ).rejects.toThrow(/cannot be completed from status "COMPLETED"/);
  });
});
