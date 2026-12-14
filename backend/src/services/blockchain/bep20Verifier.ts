import { env } from '../../config/env.js';
import { D } from '../../utils/decimal.js';
import {
  ChainPaymentVerificationInput,
  ChainPaymentVerificationResult,
  ChainPaymentVerifier,
} from './types.js';

const ERC20_TRANSFER_TOPIC =
  '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

/**
 * BNB Smart Chain BEP-20 USDT verifier via JSON-RPC (`eth_getTransactionReceipt` + `eth_blockNumber`).
 * Verifies contract address, recipient, amount (18 decimals for BSC USDT), tx status, and confirmations.
 */
export class Bep20UsdtVerifier implements ChainPaymentVerifier {
  public readonly networkId = 'bep20';

  public isConfigured(): boolean {
    return Boolean(env.TREASURY_BEP20_ADDRESS && env.BSC_RPC_URL);
  }

  private async rpcCall<T>(method: string, params: unknown[]): Promise<T> {
    const resp = await fetch(env.BSC_RPC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!resp.ok) {
      throw new Error(`BSC RPC HTTP ${resp.status}`);
    }
    const json = (await resp.json()) as { result?: T; error?: { message?: string } };
    if (json.error) {
      throw new Error(json.error.message || 'BSC RPC error');
    }
    return json.result as T;
  }

  public async verifyTransfer(
    input: ChainPaymentVerificationInput,
  ): Promise<ChainPaymentVerificationResult> {
    if (!this.isConfigured()) {
      return {
        available: false,
        verified: false,
        status: 'UNAVAILABLE',
        reason: 'BEP-20 USDT blockchain verifier is not configured on this server',
      };
    }

    if (!/^0x[a-fA-F0-9]{64}$/.test(input.txHash)) {
      return {
        available: true,
        verified: false,
        status: 'REJECTED',
        reason: 'Invalid EVM transaction hash format',
      };
    }

    try {
      const [receipt, latestBlockHex] = await Promise.all([
        this.rpcCall<{
          status?: string;
          blockNumber?: string;
          logs?: Array<{ address: string; topics: string[]; data: string }>;
        } | null>('eth_getTransactionReceipt', [input.txHash]),
        this.rpcCall<string>('eth_blockNumber', []),
      ]);

      if (!receipt || !receipt.blockNumber) {
        return {
          available: true,
          verified: false,
          status: 'PENDING_CONFIRMATIONS',
          confirmations: 0,
          reason: 'Transaction is still pending inclusion in a block',
        };
      }

      if (receipt.status !== '0x1') {
        return {
          available: true,
          verified: false,
          status: 'REJECTED',
          reason: 'Transaction reverted on-chain',
        };
      }

      const txBlock = Number.parseInt(receipt.blockNumber, 16);
      const latestBlock = Number.parseInt(latestBlockHex, 16);
      const confirmations = Math.max(0, latestBlock - txBlock + 1);

      const expectedWalletHex = input.expectedReceivingWallet.toLowerCase().replace(/^0x/, '');
      const matchingLog = receipt.logs?.find((log) => {
        if (log.address.toLowerCase() !== input.expectedTokenContract.toLowerCase()) return false;
        if (!log.topics || log.topics.length < 3) return false;
        if (log.topics[0].toLowerCase() !== ERC20_TRANSFER_TOPIC) return false;
        const toTopic = log.topics[2].toLowerCase().replace(/^0x/, '').slice(-40);
        return toTopic === expectedWalletHex;
      });

      if (!matchingLog) {
        return {
          available: true,
          verified: false,
          status: 'REJECTED',
          reason: 'No matching USDT BEP-20 Transfer to receiving treasury wallet',
        };
      }

      const rawUnits = BigInt(matchingLog.data);
      const usdtAmount = D(rawUnits.toString()).div(D(10).pow(18));
      const senderAddress = `0x${matchingLog.topics[1].slice(-40)}`;

      if (usdtAmount.lt(input.minAmountUsdt)) {
        return {
          available: true,
          verified: false,
          status: 'REJECTED',
          actualAmountUsdt: usdtAmount.toString(),
          senderAddress,
          confirmations,
          reason: `Insufficient USDT amount (${usdtAmount.toString()} < ${input.minAmountUsdt})`,
        };
      }

      if (confirmations < input.minConfirmations) {
        return {
          available: true,
          verified: false,
          status: 'PENDING_CONFIRMATIONS',
          actualAmountUsdt: usdtAmount.toString(),
          senderAddress,
          confirmations,
          reason: `Waiting for confirmations (${confirmations}/${input.minConfirmations})`,
        };
      }

      return {
        available: true,
        verified: true,
        status: 'CONFIRMED',
        actualAmountUsdt: usdtAmount.toString(),
        senderAddress,
        confirmations,
      };
    } catch (err) {
      return {
        available: false,
        verified: false,
        status: 'UNAVAILABLE',
        reason: err instanceof Error ? err.message : 'BSC RPC error',
      };
    }
  }
}
