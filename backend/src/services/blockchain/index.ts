import { env } from '../../config/env.js';
import { Bep20UsdtVerifier } from './bep20Verifier.js';
import { TonUsdtVerifier } from './tonVerifier.js';
import { Trc20UsdtVerifier } from './trc20Verifier.js';
import {
  ChainPaymentVerificationInput,
  ChainPaymentVerificationResult,
  ChainPaymentVerifier,
} from './types.js';

export interface SupportedNetworkConfig {
  id: string;
  label: string;
  tokenContract: string;
  receivingWallet: string;
  memoNote?: string;
  available: boolean;
}

export class ChainVerifierRegistry {
  private readonly verifiers = new Map<string, ChainPaymentVerifier>();

  constructor(verifiers?: ChainPaymentVerifier[]) {
    const list = verifiers ?? [
      new TonUsdtVerifier(),
      new Trc20UsdtVerifier(),
      new Bep20UsdtVerifier(),
    ];
    for (const v of list) {
      this.verifiers.set(v.networkId, v);
    }
  }

  public getSupportedNetworks(): SupportedNetworkConfig[] {
    return [
      {
        id: 'ton',
        label: 'TON Network (USDT)',
        tokenContract: env.USDT_TON_MASTER,
        receivingWallet: env.TREASURY_TON_ADDRESS,
        memoNote: 'Include your account ID in the transaction comment when sending TON USDT.',
        available: Boolean(this.verifiers.get('ton')?.isConfigured() && env.TREASURY_TON_ADDRESS),
      },
      {
        id: 'trc20',
        label: 'TRON TRC-20 (USDT)',
        tokenContract: env.USDT_TRC20_CONTRACT,
        receivingWallet: env.TREASURY_TRC20_ADDRESS,
        available: Boolean(this.verifiers.get('trc20')?.isConfigured() && env.TREASURY_TRC20_ADDRESS),
      },
      {
        id: 'bep20',
        label: 'BNB Smart Chain BEP-20 (USDT)',
        tokenContract: env.USDT_BEP20_CONTRACT,
        receivingWallet: env.TREASURY_BEP20_ADDRESS,
        available: Boolean(this.verifiers.get('bep20')?.isConfigured() && env.TREASURY_BEP20_ADDRESS),
      },
    ];
  }

  public getNetwork(networkId: string): SupportedNetworkConfig | undefined {
    return this.getSupportedNetworks().find((n) => n.id === networkId);
  }

  public async verify(input: ChainPaymentVerificationInput): Promise<ChainPaymentVerificationResult> {
    const verifier = this.verifiers.get(input.networkId);
    if (!verifier) {
      return {
        available: false,
        verified: false,
        status: 'UNAVAILABLE',
        reason: `No payment verification service implemented for network "${input.networkId}"`,
      };
    }
    return verifier.verifyTransfer(input);
  }
}

export * from './types.js';
