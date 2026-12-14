import { env } from '../../config/env.js';
import { D } from '../../utils/decimal.js';
import {
  ChainPaymentVerificationInput,
  ChainPaymentVerificationResult,
  ChainPaymentVerifier,
} from './types.js';

/**
 * TON USDT Jetton transfer verifier via TON Center API v3 (`/jetton/transfers`).
 * Requires TREASURY_TON_ADDRESS; TON_API_KEY is optional (recommended for higher rate limits).
 */
export class TonUsdtVerifier implements ChainPaymentVerifier {
  public readonly networkId = 'ton';

  public isConfigured(): boolean {
    return Boolean(env.TREASURY_TON_ADDRESS && env.TON_API_BASE_URL);
  }

  public async verifyTransfer(
    input: ChainPaymentVerificationInput,
  ): Promise<ChainPaymentVerificationResult> {
    if (!this.isConfigured()) {
      return {
        available: false,
        verified: false,
        status: 'UNAVAILABLE',
        reason: 'TON USDT blockchain verifier is not configured on this server',
      };
    }

    try {
      const base = env.TON_API_BASE_URL.replace(/\/+$/, '').replace(/\/api\/v2$/i, '/api/v3');
      const url = new URL(`${base}/jetton/transfers`);
      url.searchParams.set('owner_address', input.expectedReceivingWallet);
      url.searchParams.set('jetton_master', input.expectedTokenContract);
      url.searchParams.set('direction', 'in');
      url.searchParams.set('limit', '25');

      const headers: Record<string, string> = {};
      if (env.TON_API_KEY) {
        headers['X-API-Key'] = env.TON_API_KEY;
      }

      const response = await fetch(url.toString(), {
        headers,
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        return {
          available: false,
          verified: false,
          status: 'UNAVAILABLE',
          reason: `TON API returned HTTP ${response.status}`,
        };
      }

      const body = (await response.json()) as {
        jetton_transfers?: Array<{
          transaction_hash?: string;
          trace_id?: string;
          source?: string;
          destination?: string;
          amount?: string;
          transaction_aborted?: boolean;
          jetton_master?: string;
        }>;
      };

      const targetHash = input.txHash.trim().toLowerCase();
      const match = body.jetton_transfers?.find(
        (tx) =>
          tx.transaction_hash?.toLowerCase() === targetHash ||
          tx.trace_id?.toLowerCase() === targetHash,
      );

      if (!match) {
        return {
          available: true,
          verified: false,
          status: 'REJECTED',
          reason: 'USDT Jetton transfer not found for configured TON receiving wallet',
        };
      }

      if (match.transaction_aborted) {
        return {
          available: true,
          verified: false,
          status: 'REJECTED',
          reason: 'TON Jetton transfer was aborted on-chain',
        };
      }

      // USDT on TON has 6 decimals
      const usdtAmount = D(match.amount ?? '0').div(1_000_000);
      if (usdtAmount.lt(input.minAmountUsdt)) {
        return {
          available: true,
          verified: false,
          status: 'REJECTED',
          actualAmountUsdt: usdtAmount.toString(),
          senderAddress: match.source,
          reason: `Insufficient TON USDT amount (${usdtAmount.toString()} < ${input.minAmountUsdt})`,
        };
      }

      return {
        available: true,
        verified: true,
        status: 'CONFIRMED',
        actualAmountUsdt: usdtAmount.toString(),
        senderAddress: match.source,
        confirmations: input.minConfirmations,
      };
    } catch (err) {
      return {
        available: false,
        verified: false,
        status: 'UNAVAILABLE',
        reason: err instanceof Error ? err.message : 'TON RPC error',
      };
    }
  }
}
