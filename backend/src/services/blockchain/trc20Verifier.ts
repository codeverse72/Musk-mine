import { env } from '../../config/env.js';
import { D } from '../../utils/decimal.js';
import {
  ChainPaymentVerificationInput,
  ChainPaymentVerificationResult,
  ChainPaymentVerifier,
} from './types.js';

/**
 * TRON TRC-20 USDT transfer verifier via TronGrid API.
 * Fails closed (`UNAVAILABLE`) unless TREASURY_TRC20_ADDRESS and TRONGRID_API_KEY are configured.
 */
export class Trc20UsdtVerifier implements ChainPaymentVerifier {
  public readonly networkId = 'trc20';

  public isConfigured(): boolean {
    return Boolean(env.TREASURY_TRC20_ADDRESS && env.TRONGRID_API_BASE_URL);
  }

  public async verifyTransfer(
    input: ChainPaymentVerificationInput,
  ): Promise<ChainPaymentVerificationResult> {
    if (!this.isConfigured()) {
      return {
        available: false,
        verified: false,
        status: 'UNAVAILABLE',
        reason: 'TRC-20 USDT blockchain verifier is not configured on this server',
      };
    }

    try {
      const base = env.TRONGRID_API_BASE_URL.replace(/\/+$/, '');
      const headers: Record<string, string> = {};
      if (env.TRONGRID_API_KEY) {
        headers['TRON-PRO-API-KEY'] = env.TRONGRID_API_KEY;
      }

      const eventsResp = await fetch(`${base}/v1/transactions/${encodeURIComponent(input.txHash)}/events`, {
        headers,
        signal: AbortSignal.timeout(10_000),
      });
      if (!eventsResp.ok) {
        return {
          available: false,
          verified: false,
          status: 'UNAVAILABLE',
          reason: `TronGrid API returned HTTP ${eventsResp.status}`,
        };
      }

      const payload = (await eventsResp.json()) as {
        data?: Array<{
          contract_address?: string;
          event_name?: string;
          result?: { from?: string; to?: string; value?: string };
        }>;
      };

      const transferEvent = payload.data?.find(
        (ev) =>
          ev.event_name === 'Transfer' &&
          ev.contract_address?.toLowerCase() === input.expectedTokenContract.toLowerCase(),
      );

      if (!transferEvent || !transferEvent.result) {
        return {
          available: true,
          verified: false,
          status: 'REJECTED',
          reason: 'No matching USDT TRC-20 Transfer event found for transaction hash',
        };
      }

      if (transferEvent.result.to?.toLowerCase() !== input.expectedReceivingWallet.toLowerCase()) {
        return {
          available: true,
          verified: false,
          status: 'REJECTED',
          reason: 'Transaction recipient address does not match treasury address',
        };
      }

      const usdtAmount = D(transferEvent.result.value ?? '0').div(1_000_000);
      if (usdtAmount.lt(input.minAmountUsdt)) {
        return {
          available: true,
          verified: false,
          status: 'REJECTED',
          reason: `Insufficient USDT amount (${usdtAmount.toString()} < ${input.minAmountUsdt})`,
          actualAmountUsdt: usdtAmount.toString(),
        };
      }

      return {
        available: true,
        verified: true,
        status: 'CONFIRMED',
        actualAmountUsdt: usdtAmount.toString(),
        senderAddress: transferEvent.result.from,
        confirmations: input.minConfirmations,
      };
    } catch (err) {
      return {
        available: false,
        verified: false,
        status: 'UNAVAILABLE',
        reason: err instanceof Error ? err.message : 'TronGrid RPC error',
      };
    }
  }
}
