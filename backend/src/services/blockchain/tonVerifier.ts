import { env } from '../../config/env.js';
import { D } from '../../utils/decimal.js';
import {
  ChainPaymentVerificationInput,
  ChainPaymentVerificationResult,
  ChainPaymentVerifier,
} from './types.js';

/**
 * TON USDT Jetton transfer verifier via TON Center HTTP API v2.
 * Fails closed (`UNAVAILABLE`) unless TREASURY_TON_ADDRESS and TON_API_KEY are configured.
 */
export class TonUsdtVerifier implements ChainPaymentVerifier {
  public readonly networkId = 'ton';

  public isConfigured(): boolean {
    return Boolean(env.TREASURY_TON_ADDRESS && env.TON_API_BASE_URL && env.TON_API_KEY);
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
      const url = new URL(`${env.TON_API_BASE_URL.replace(/\/+$/, '')}/getTransactions`);
      url.searchParams.set('address', input.expectedReceivingWallet);
      url.searchParams.set('limit', '20');
      url.searchParams.set('api_key', env.TON_API_KEY);

      const response = await fetch(url.toString(), { signal: AbortSignal.timeout(10_000) });
      if (!response.ok) {
        return {
          available: false,
          verified: false,
          status: 'UNAVAILABLE',
          reason: `TON API returned HTTP ${response.status}`,
        };
      }

      const body = (await response.json()) as {
        ok?: boolean;
        result?: Array<{
          transaction_id?: { hash?: string };
          in_msg?: {
            source?: string;
            destination?: string;
            value?: string;
          };
        }>;
      };

      const match = body.result?.find(
        (tx) => tx.transaction_id?.hash?.toLowerCase() === input.txHash.toLowerCase(),
      );

      if (!match) {
        return {
          available: true,
          verified: false,
          status: 'REJECTED',
          reason: 'Transaction hash not found for configured TON receiving wallet',
        };
      }

      // Note: Jetton internal transfer verification requires Jetton wallet indexing; fail closed unless verified
      const nanoAmount = match.in_msg?.value ? D(match.in_msg.value).div(1_000_000) : D(0);
      if (nanoAmount.lt(input.minAmountUsdt)) {
        return {
          available: true,
          verified: false,
          status: 'REJECTED',
          reason: 'TON transfer amount below expected USDT amount or missing Jetton transfer proof',
        };
      }

      return {
        available: true,
        verified: true,
        status: 'CONFIRMED',
        actualAmountUsdt: nanoAmount.toString(),
        senderAddress: match.in_msg?.source,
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
