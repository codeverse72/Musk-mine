import { API_BASE_URL, IS_MOCK_MODE } from '../config/constants';
import {
  DepositInfo,
  EnergyState,
  MiningState,
  ReferralInfo,
  RocketConfig,
  RocketPaymentConfig,
  RocketPaymentMethod,
  RocketPurchaseRecord,
  SellingConfig,
  SellingRecord,
  UserProfile,
  WithdrawalEligibility,
  WithdrawalRecord,
} from '../types';
import { mockBackend } from './mockBackend';
import { getTelegramInitData } from './telegram';

export class ApiClientError extends Error {
  status?: number;
  isNetworkError: boolean;

  constructor(message: string, options?: { status?: number; isNetworkError?: boolean }) {
    super(message);
    this.name = 'ApiClientError';
    this.status = options?.status;
    this.isNetworkError = Boolean(options?.isNetworkError);
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API_BASE_URL) {
    throw new ApiClientError('VITE_API_BASE_URL is not configured.', {
      isNetworkError: true,
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': getTelegramInitData(),
        ...(init?.headers ?? {}),
      },
    });

    if (!response.ok) {
      let errorMessage = `Request failed (${response.status})`;
      try {
        const body = (await response.json()) as { message?: string; error?: string };
        errorMessage = body.message || body.error || errorMessage;
      } catch {
        // Ignore invalid JSON error payload
      }
      throw new ApiClientError(errorMessage, { status: response.status });
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof ApiClientError) throw err;
    const message =
      err instanceof DOMException && err.name === 'AbortError'
        ? 'Backend request timed out.'
        : 'Unable to reach MUSK MINE backend service.';
    throw new ApiClientError(message, { isNetworkError: true });
  } finally {
    clearTimeout(timeout);
  }
}

export const apiClient = {
  async fetchUserProfile(): Promise<UserProfile> {
    if (IS_MOCK_MODE) return mockBackend.fetchUserProfile();
    return requestJson<UserProfile>('/api/user/profile');
  },

  async fetchTokenBalance(): Promise<{ availableBalanceMusk: number; baseMinedMusk: number }> {
    if (IS_MOCK_MODE) {
      const mining = await mockBackend.fetchMiningInfo();
      return {
        availableBalanceMusk: mining.availableBalanceMusk,
        baseMinedMusk: mining.baseMinedMusk,
      };
    }
    return requestJson<{ availableBalanceMusk: number; baseMinedMusk: number }>(
      '/api/tokens/balance',
    );
  },

  async fetchMiningInfo(): Promise<MiningState> {
    if (IS_MOCK_MODE) return mockBackend.fetchMiningInfo();
    return requestJson<MiningState>('/api/mining/status');
  },

  async fetchEnergyStatus(): Promise<EnergyState> {
    if (IS_MOCK_MODE) return mockBackend.fetchEnergyStatus();
    return requestJson<EnergyState>('/api/energy/status');
  },

  async toggleMiningStatus(): Promise<{ mining: MiningState; energy: EnergyState }> {
    if (IS_MOCK_MODE) return mockBackend.toggleMiningStatus();
    return requestJson<{ mining: MiningState; energy: EnergyState }>('/api/mining/toggle', {
      method: 'POST',
    });
  },

  async fetchRockets(): Promise<RocketConfig[]> {
    if (IS_MOCK_MODE) return mockBackend.fetchRockets();
    return requestJson<RocketConfig[]>('/api/rockets');
  },

  async fetchRocketPaymentConfig(): Promise<RocketPaymentConfig> {
    if (IS_MOCK_MODE) return mockBackend.fetchRocketPaymentConfig();
    return requestJson<RocketPaymentConfig>('/api/rockets/payment-config');
  },

  async fetchRocketPurchaseHistory(): Promise<RocketPurchaseRecord[]> {
    if (IS_MOCK_MODE) return mockBackend.fetchRocketPurchaseHistory();
    return requestJson<RocketPurchaseRecord[]>('/api/rockets/purchases');
  },

  async purchaseRocket(payload: {
    rocketId: string;
    paymentMethod: RocketPaymentMethod;
    idempotencyKey: string;
    networkId?: string;
    txHash?: string;
  }): Promise<{
    purchase: RocketPurchaseRecord;
    mining: MiningState;
    energy: EnergyState;
    usdCreditBalance: number;
    userLevel: number;
  }> {
    if (IS_MOCK_MODE) return mockBackend.purchaseRocket(payload);
    return requestJson('/api/rockets/purchase', {
      method: 'POST',
      headers: {
        'Idempotency-Key': payload.idempotencyKey,
      },
      body: JSON.stringify(payload),
    });
  },

  async activateOwnedRocket(
    rocketId: string,
  ): Promise<{ mining: MiningState; energy: EnergyState; userLevel: number }> {
    if (IS_MOCK_MODE) return mockBackend.activateOwnedRocket(rocketId);
    return requestJson<{ mining: MiningState; energy: EnergyState; userLevel: number }>(
      '/api/rockets/activate',
      {
        method: 'POST',
        body: JSON.stringify({ rocketId }),
      },
    );
  },

  async fetchSellingInfo(): Promise<SellingConfig> {
    if (IS_MOCK_MODE) return mockBackend.fetchSellingInfo();
    return requestJson<SellingConfig>('/api/sell/info');
  },

  async fetchSellingHistory(): Promise<SellingRecord[]> {
    if (IS_MOCK_MODE) return mockBackend.fetchSellingHistory();
    return requestJson<SellingRecord[]>('/api/sell/history');
  },

  async submitTokenSale(amountMusk: number): Promise<{
    mining: MiningState;
    selling: SellingConfig;
    soldMusk: number;
    creditedUsd: number;
    record: SellingRecord;
  }> {
    if (IS_MOCK_MODE) return mockBackend.submitTokenSale(amountMusk);
    return requestJson('/api/sell/submit', {
      method: 'POST',
      body: JSON.stringify({ amountMusk }),
    });
  },

  async fetchDepositInfo(): Promise<DepositInfo> {
    if (IS_MOCK_MODE) return mockBackend.fetchDepositInfo();
    return requestJson<DepositInfo>('/api/deposit/info');
  },

  async submitDepositTxHash(txHash: string, networkId: string): Promise<DepositInfo> {
    if (IS_MOCK_MODE) return mockBackend.submitDepositTxHash(txHash, networkId);
    return requestJson<DepositInfo>('/api/deposit/submit', {
      method: 'POST',
      body: JSON.stringify({ txHash, networkId }),
    });
  },

  async fetchDepositStatus(): Promise<DepositInfo> {
    if (IS_MOCK_MODE) return mockBackend.fetchDepositInfo();
    return requestJson<DepositInfo>('/api/deposit/status');
  },

  async fetchReferralStatus(): Promise<ReferralInfo> {
    if (IS_MOCK_MODE) return mockBackend.fetchReferralStatus();
    return requestJson<ReferralInfo>('/api/referrals/status');
  },

  async fetchWithdrawalEligibility(): Promise<WithdrawalEligibility> {
    if (IS_MOCK_MODE) return mockBackend.fetchWithdrawalEligibility();
    return requestJson<WithdrawalEligibility>('/api/withdrawals/eligibility');
  },

  async submitWithdrawalRequest(payload: {
    amountUsdt: number;
    network: string;
    destinationAddress: string;
  }): Promise<{ eligibility: WithdrawalEligibility; record: WithdrawalRecord }> {
    if (IS_MOCK_MODE) return mockBackend.submitWithdrawalRequest(payload);
    return requestJson('/api/withdrawals/request', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async fetchWithdrawalHistory(): Promise<WithdrawalRecord[]> {
    if (IS_MOCK_MODE) return mockBackend.fetchWithdrawalHistory();
    return requestJson<WithdrawalRecord[]>('/api/withdrawals/history');
  },
};
