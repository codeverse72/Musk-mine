export interface ChainPaymentVerificationInput {
  networkId: string;
  txHash: string;
  expectedReceivingWallet: string;
  expectedTokenContract: string;
  minAmountUsdt: string;
  minConfirmations: number;
}

export interface ChainPaymentVerificationResult {
  available: boolean;
  verified: boolean;
  status: 'CONFIRMED' | 'PENDING_CONFIRMATIONS' | 'REJECTED' | 'UNAVAILABLE';
  reason?: string;
  actualAmountUsdt?: string;
  senderAddress?: string;
  confirmations?: number;
}

export interface ChainPaymentVerifier {
  readonly networkId: string;
  isConfigured(): boolean;
  verifyTransfer(input: ChainPaymentVerificationInput): Promise<ChainPaymentVerificationResult>;
}
