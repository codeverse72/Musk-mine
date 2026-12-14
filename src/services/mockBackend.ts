import {
  BASE_MINING_SPEED_PER_MINUTE,
  BASE_VIRTUAL_POWER_KW,
  DEFAULT_ENERGY_CONFIG,
  DEFAULT_MIN_WITHDRAWAL_USDT,
  MIN_SELL_MUSK,
  REQUIRED_DEPOSIT_USDT,
  REQUIRED_VERIFIED_REFERRALS,
  SELL_RATE_MUSK_UNIT,
  SELL_RATE_USD_UNIT,
  STORAGE_KEYS,
  TELEGRAM_BOT_USERNAME,
} from '../config/constants';
import { getRocketById, ROCKETS_CATALOG } from '../config/rockets';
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
import { calculateSellUsdEstimate } from '../utils/calculations';
import { computeLiveMiningSnapshot } from './mining';
import { getTelegramWebApp, isInsideTelegram } from './telegram';

/**
 * ISOLATED DEVELOPMENT SANDBOX
 * Used ONLY when VITE_API_BASE_URL is not configured.
 * Never ships or pretends real on-chain verification or server authorization.
 */
interface MockStore {
  userLevel: number;
  mining: MiningState;
  energy: EnergyState;
  usdCreditBalance: number;
  rewardReserveUsd: number;
  sellingHistory: SellingRecord[];
  rocketPurchases: RocketPurchaseRecord[];
  usedTxHashes: string[];
  depositStatus: DepositInfo['verificationStatus'];
  refundCredited: boolean;
  verifiedAt?: string;
  submittedTxHash: string | null;
  selectedNetworkId: string | null;
  verifiedReferrals: number;
  unlockedVia: 'deposit' | null;
  withdrawals: WithdrawalRecord[];
}

const DEFAULT_SANDBOX_RESERVE_USD = 2500;

const ROCKET_PAYMENT_NETWORKS = [
  {
    id: 'ton',
    label: 'TON Network (USDT)',
    tokenContract: 'EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs',
    treasuryAddress: 'UQBGdgDogsxtpbFIvzAFnIByU3E3PlXsdkt_xyuG4S-gzvgR',
    memoNote: 'Include your account ID in the transaction comment when sending TON USDT.',
  },
  {
    id: 'trc20',
    label: 'TRON TRC-20 (USDT)',
    tokenContract: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
    treasuryAddress: 'TJLEgXHdGG3fxwn1UiHvpDoqz29FmJshCv',
  },
  {
    id: 'bep20',
    label: 'BNB Smart Chain BEP-20 (USDT)',
    tokenContract: '0x55d398326f99059fF775485246999027B3197955',
    treasuryAddress: '0xc25C9522eD01EC3C857d44133F33F7A765aB7eB1',
  },
];

function createInitialMockStore(): MockStore {
  const now = Date.now();
  const starter = ROCKETS_CATALOG[0];
  return {
    userLevel: 1,
    mining: {
      baseMinedMusk: 0,
      availableBalanceMusk: 0,
      baseEnergyConsumedWh: 0,
      lastSyncedAtMs: now,
      baseMiningRatePerMinute: BASE_MINING_SPEED_PER_MINUTE,
      basePowerKw: BASE_VIRTUAL_POWER_KW,
      multiplier: starter.multiplier,
      powerOutputKw: starter.powerOutputKw,
      miningRatePerMinute: starter.miningRatePerMinute,
      miningRatePerHour: starter.miningRatePerHour,
      activeRocketId: starter.id,
      ownedRocketIds: [starter.id],
      status: 'ACTIVE',
    },
    energy: {
      current: DEFAULT_ENERGY_CONFIG.maxEnergy,
      max: DEFAULT_ENERGY_CONFIG.maxEnergy,
      recoveryPerHour: DEFAULT_ENERGY_CONFIG.recoveryPerHour,
      recoveryPerMinute: DEFAULT_ENERGY_CONFIG.recoveryPerMinute,
      consumptionPerHour: starter.energyConsumptionPerHour,
      lastUpdatedAtMs: now,
    },
    usdCreditBalance: 0,
    rewardReserveUsd: DEFAULT_SANDBOX_RESERVE_USD,
    sellingHistory: [],
    rocketPurchases: [],
    usedTxHashes: [],
    depositStatus: 'not_submitted',
    refundCredited: false,
    submittedTxHash: null,
    selectedNetworkId: null,
    verifiedReferrals: 0,
    unlockedVia: null,
    withdrawals: [],
  };
}

function loadStore(): MockStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.MOCK_STATE);
    if (!raw) {
      const fresh = createInitialMockStore();
      localStorage.setItem(STORAGE_KEYS.MOCK_STATE, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<MockStore>;
    const defaults = createInitialMockStore();
    const merged: MockStore = {
      ...defaults,
      ...parsed,
      mining: {
        ...defaults.mining,
        ...(parsed.mining ?? {}),
      },
      energy: {
        ...defaults.energy,
        ...(parsed.energy ?? {}),
      },
      rewardReserveUsd:
        typeof parsed.rewardReserveUsd === 'number'
          ? parsed.rewardReserveUsd
          : defaults.rewardReserveUsd,
      sellingHistory: Array.isArray(parsed.sellingHistory)
        ? parsed.sellingHistory
        : defaults.sellingHistory,
      rocketPurchases: Array.isArray(parsed.rocketPurchases)
        ? parsed.rocketPurchases
        : defaults.rocketPurchases,
      usedTxHashes: Array.isArray(parsed.usedTxHashes)
        ? parsed.usedTxHashes
        : defaults.usedTxHashes,
      withdrawals: Array.isArray(parsed.withdrawals)
        ? parsed.withdrawals
        : defaults.withdrawals,
    };

    // Preserve existing token/USD balances while syncing authoritative speed, power & energy constants
    const activeRocket = getRocketById(merged.mining.activeRocketId);
    merged.mining.baseMiningRatePerMinute = BASE_MINING_SPEED_PER_MINUTE;
    merged.mining.basePowerKw = BASE_VIRTUAL_POWER_KW;
    merged.mining.multiplier = activeRocket.multiplier;
    merged.mining.powerOutputKw = activeRocket.powerOutputKw;
    merged.mining.miningRatePerMinute = activeRocket.miningRatePerMinute;
    merged.mining.miningRatePerHour = activeRocket.miningRatePerHour;
    merged.mining.baseEnergyConsumedWh =
      typeof merged.mining.baseEnergyConsumedWh === 'number'
        ? merged.mining.baseEnergyConsumedWh
        : 0;
    merged.energy.max = DEFAULT_ENERGY_CONFIG.maxEnergy;
    merged.energy.recoveryPerHour = DEFAULT_ENERGY_CONFIG.recoveryPerHour;
    merged.energy.recoveryPerMinute = DEFAULT_ENERGY_CONFIG.recoveryPerMinute;
    merged.energy.consumptionPerHour = activeRocket.energyConsumptionPerHour;
    return merged;
  } catch {
    return createInitialMockStore();
  }
}

function saveStore(store: MockStore): void {
  try {
    localStorage.setItem(STORAGE_KEYS.MOCK_STATE, JSON.stringify(store));
  } catch {
    // Ignore storage quota issues
  }
}

function settleElapsedIntoStore(store: MockStore): MockStore {
  const now = Date.now();
  const snap = computeLiveMiningSnapshot(store.mining, store.energy, now);
  const next: MockStore = {
    ...store,
    mining: {
      ...store.mining,
      baseMinedMusk: snap.totalMinedMusk,
      availableBalanceMusk: snap.availableBalanceMusk,
      baseEnergyConsumedWh: snap.liveEnergyConsumedWh,
      lastSyncedAtMs: now,
    },
    energy: {
      ...store.energy,
      current: snap.liveEnergy,
      lastUpdatedAtMs: now,
    },
  };
  saveStore(next);
  return next;
}

function buildSellingConfig(store: MockStore): SellingConfig {
  const activeRocket = getRocketById(store.mining.activeRocketId);
  const projectedDailyEmissionMusk = Math.round(activeRocket.miningRatePerMinute * 60 * 24);
  const projectedDailyEmissionUsd = Number(
    calculateSellUsdEstimate(projectedDailyEmissionMusk, SELL_RATE_MUSK_UNIT, SELL_RATE_USD_UNIT).toFixed(4),
  );
  const reserveSupported =
    store.rewardReserveUsd > 0 && store.rewardReserveUsd >= projectedDailyEmissionUsd;

  return {
    rateMuskPerUnit: SELL_RATE_MUSK_UNIT,
    rateUsdPerUnit: SELL_RATE_USD_UNIT,
    minSellMusk: MIN_SELL_MUSK,
    usdCreditBalance: store.usdCreditBalance,
    sellingEnabled: reserveSupported,
    rewardReserveUsd: store.rewardReserveUsd,
    projectedDailyEmissionMusk,
    projectedDailyEmissionUsd,
    reserveSupported,
    maxRedeemableUsd: reserveSupported ? store.rewardReserveUsd : 0,
    reserveStatusMessage: reserveSupported
      ? `Reward reserve ($${store.rewardReserveUsd.toFixed(2)}) covers 24h projected emissions ($${projectedDailyEmissionUsd.toFixed(2)}/day).`
      : `Token selling paused: reward reserve ($${store.rewardReserveUsd.toFixed(2)}) does not cover 24h projected emissions ($${projectedDailyEmissionUsd.toFixed(2)}/day).`,
  };
}

function computePendingWithdrawalUsdt(withdrawals: WithdrawalRecord[]): number {
  return withdrawals.reduce((sum, item) => {
    if (
      item.status === 'Pending' ||
      item.status === 'Under Review' ||
      item.status === 'Approved' ||
      item.status === 'Processing'
    ) {
      return sum + item.amountUsdt;
    }
    return sum;
  }, 0);
}

const delay = (ms = 240) => new Promise((resolve) => setTimeout(resolve, ms));

export const mockBackend = {
  async fetchUserProfile(): Promise<UserProfile> {
    await delay(120);
    const store = loadStore();
    const tgUser = getTelegramWebApp()?.initDataUnsafe?.user;
    return {
      id: tgUser ? `TG-${tgUser.id}` : 'MM-849201',
      telegramId: tgUser?.id ?? 849201,
      username: tgUser?.username ? `@${tgUser.username}` : '@orbital_miner',
      displayName: tgUser
        ? [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ')
        : 'Alex Mercer',
      avatarUrl: tgUser?.photo_url,
      level: store.userLevel,
      joinedAt: '2026-01-15T00:00:00.000Z',
      isTelegramEnvironment: isInsideTelegram(),
    };
  },

  async fetchMiningInfo(): Promise<MiningState> {
    await delay(100);
    const store = settleElapsedIntoStore(loadStore());
    return store.mining;
  },

  async fetchEnergyStatus(): Promise<EnergyState> {
    await delay(100);
    const store = settleElapsedIntoStore(loadStore());
    return store.energy;
  },

  async toggleMiningStatus(): Promise<{ mining: MiningState; energy: EnergyState }> {
    await delay(160);
    const store = settleElapsedIntoStore(loadStore());
    const nextStatus = store.mining.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    if (nextStatus === 'ACTIVE' && store.energy.current < 1) {
      throw new Error('Energy exhausted. Wait for orbital cells to recharge (10 units/hr).');
    }
    store.mining.status = nextStatus;
    saveStore(store);
    return { mining: store.mining, energy: store.energy };
  },

  async fetchRockets(): Promise<RocketConfig[]> {
    await delay(80);
    return ROCKETS_CATALOG;
  },

  async fetchRocketPaymentConfig(): Promise<RocketPaymentConfig> {
    await delay(80);
    return {
      usdWalletEnabled: true,
      usdtEnabled: true,
      supportedNetworks: ROCKET_PAYMENT_NETWORKS,
    };
  },

  async fetchRocketPurchaseHistory(): Promise<RocketPurchaseRecord[]> {
    await delay(80);
    const store = loadStore();
    return store.rocketPurchases;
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
    await delay(320);
    const store = settleElapsedIntoStore(loadStore());

    // Idempotent duplicate check
    const existingOrder = store.rocketPurchases.find(
      (p) => p.idempotencyKey === payload.idempotencyKey,
    );
    if (existingOrder) {
      return {
        purchase: existingOrder,
        mining: store.mining,
        energy: store.energy,
        usdCreditBalance: store.usdCreditBalance,
        userLevel: store.userLevel,
      };
    }

    const target = ROCKETS_CATALOG.find((r) => r.id === payload.rocketId);
    if (!target) {
      throw new Error('Selected rocket model was not found.');
    }
    if (target.priceUsd <= 0 || store.mining.ownedRocketIds.includes(target.id)) {
      throw new Error('This rocket is already owned. Activate it directly without payment.');
    }

    if (payload.paymentMethod === 'usd_wallet') {
      if (store.usdCreditBalance < target.priceUsd) {
        throw new Error(
          `Insufficient USD wallet balance ($${store.usdCreditBalance.toFixed(2)} available, $${target.priceUsd.toFixed(2)} required).`,
        );
      }

      // Atomic deduction + activation while preserving all accumulated MUSK
      store.usdCreditBalance = Number((store.usdCreditBalance - target.priceUsd).toFixed(6));
      store.mining.ownedRocketIds.push(target.id);
      store.mining.activeRocketId = target.id;
      store.mining.baseMiningRatePerMinute = BASE_MINING_SPEED_PER_MINUTE;
      store.mining.basePowerKw = BASE_VIRTUAL_POWER_KW;
      store.mining.multiplier = target.multiplier;
      store.mining.powerOutputKw = target.powerOutputKw;
      store.mining.miningRatePerMinute = target.miningRatePerMinute;
      store.mining.miningRatePerHour = target.miningRatePerHour;
      store.energy.consumptionPerHour = target.energyConsumptionPerHour;
      store.userLevel = Math.max(store.userLevel, target.level);

      const confirmedRecord: RocketPurchaseRecord = {
        id: `RKT-${Date.now().toString().slice(-6)}`,
        idempotencyKey: payload.idempotencyKey,
        rocketId: target.id,
        rocketName: target.name,
        amountUsd: target.priceUsd,
        currency: 'USD',
        paymentMethod: 'usd_wallet',
        status: 'Confirmed',
        createdAt: new Date().toISOString(),
        confirmedAt: new Date().toISOString(),
        note: 'Paid via in-app USD wallet balance',
      };
      store.rocketPurchases.unshift(confirmedRecord);
      saveStore(store);

      return {
        purchase: confirmedRecord,
        mining: store.mining,
        energy: store.energy,
        usdCreditBalance: store.usdCreditBalance,
        userLevel: store.userLevel,
      };
    }

    // USDT On-chain payment workflow: NEVER activate before confirmed payment
    const network = ROCKET_PAYMENT_NETWORKS.find((n) => n.id === payload.networkId);
    if (!network) {
      throw new Error('Select a valid USDT payment network.');
    }
    const cleanHash = (payload.txHash ?? '').trim();
    if (cleanHash.length < 16) {
      throw new Error('Enter a valid USDT transaction hash (minimum 16 characters).');
    }
    const normalizedHash = cleanHash.toLowerCase();
    if (
      store.usedTxHashes.includes(normalizedHash) ||
      store.submittedTxHash?.toLowerCase() === normalizedHash
    ) {
      throw new Error('This transaction hash has already been submitted.');
    }

    store.usedTxHashes.push(normalizedHash);

    const pendingRecord: RocketPurchaseRecord = {
      id: `RKT-${Date.now().toString().slice(-6)}`,
      idempotencyKey: payload.idempotencyKey,
      rocketId: target.id,
      rocketName: target.name,
      amountUsd: target.priceUsd,
      currency: 'USDT',
      paymentMethod: 'usdt',
      networkLabel: network.label,
      txHash: cleanHash,
      status: 'Pending',
      createdAt: new Date().toISOString(),
      note: 'Awaiting on-chain USDT confirmation before rocket activation',
    };
    store.rocketPurchases.unshift(pendingRecord);
    saveStore(store);

    return {
      purchase: pendingRecord,
      mining: store.mining,
      energy: store.energy,
      usdCreditBalance: store.usdCreditBalance,
      userLevel: store.userLevel,
    };
  },

  async activateOwnedRocket(
    rocketId: string,
  ): Promise<{ mining: MiningState; energy: EnergyState; userLevel: number }> {
    await delay(180);
    const store = settleElapsedIntoStore(loadStore());
    const target = ROCKETS_CATALOG.find((r) => r.id === rocketId);
    if (!target) {
      throw new Error('Rocket not found.');
    }
    if (!store.mining.ownedRocketIds.includes(target.id)) {
      throw new Error('You must purchase this rocket before activating it.');
    }

    store.mining.activeRocketId = target.id;
    store.mining.baseMiningRatePerMinute = BASE_MINING_SPEED_PER_MINUTE;
    store.mining.basePowerKw = BASE_VIRTUAL_POWER_KW;
    store.mining.multiplier = target.multiplier;
    store.mining.powerOutputKw = target.powerOutputKw;
    store.mining.miningRatePerMinute = target.miningRatePerMinute;
    store.mining.miningRatePerHour = target.miningRatePerHour;
    store.energy.consumptionPerHour = target.energyConsumptionPerHour;
    saveStore(store);

    return {
      mining: store.mining,
      energy: store.energy,
      userLevel: store.userLevel,
    };
  },

  async fetchSellingInfo(): Promise<SellingConfig> {
    await delay(80);
    const store = loadStore();
    return buildSellingConfig(store);
  },

  async fetchSellingHistory(): Promise<SellingRecord[]> {
    await delay(80);
    const store = loadStore();
    return store.sellingHistory;
  },

  async submitTokenSale(amountMusk: number): Promise<{
    mining: MiningState;
    selling: SellingConfig;
    soldMusk: number;
    creditedUsd: number;
    record: SellingRecord;
  }> {
    await delay(320);
    const store = settleElapsedIntoStore(loadStore());
    const currentConfig = buildSellingConfig(store);

    if (!currentConfig.sellingEnabled || !currentConfig.reserveSupported) {
      throw new Error(currentConfig.reserveStatusMessage);
    }
    if (!Number.isFinite(amountMusk) || amountMusk < MIN_SELL_MUSK) {
      throw new Error(`Minimum sell order is ${MIN_SELL_MUSK} MUSK.`);
    }
    if (amountMusk > store.mining.availableBalanceMusk) {
      throw new Error('Sell quantity exceeds available MUSK balance.');
    }

    const creditedUsd = Number(
      calculateSellUsdEstimate(amountMusk, SELL_RATE_MUSK_UNIT, SELL_RATE_USD_UNIT).toFixed(6),
    );
    if (creditedUsd > store.rewardReserveUsd) {
      throw new Error('Reward reserve insufficient to back this redemption amount.');
    }

    store.mining.availableBalanceMusk -= amountMusk;
    store.rewardReserveUsd = Number((store.rewardReserveUsd - creditedUsd).toFixed(6));
    store.usdCreditBalance = Number((store.usdCreditBalance + creditedUsd).toFixed(6));

    const record: SellingRecord = {
      id: `SELL-${Date.now().toString().slice(-6)}`,
      muskSold: amountMusk,
      usdCredited: creditedUsd,
      createdAt: new Date().toISOString(),
      status: 'Completed',
    };
    store.sellingHistory.unshift(record);
    saveStore(store);

    return {
      mining: store.mining,
      selling: buildSellingConfig(store),
      soldMusk: amountMusk,
      creditedUsd,
      record,
    };
  },

  async fetchDepositInfo(): Promise<DepositInfo> {
    await delay(100);
    const store = loadStore();
    return {
      requiredAmountUsdt: REQUIRED_DEPOSIT_USDT,
      refundCreditUsd: REQUIRED_DEPOSIT_USDT,
      refundCredited: store.refundCredited,
      supportedNetworks: ROCKET_PAYMENT_NETWORKS.map((n) => ({
        id: n.id,
        label: n.label,
        depositAddress: n.treasuryAddress,
        memoNote: n.memoNote,
      })),
      submittedTxHash: store.submittedTxHash,
      selectedNetworkId: store.selectedNetworkId,
      verificationStatus: store.depositStatus,
      verifiedAt: store.verifiedAt,
    };
  },

  async submitDepositTxHash(txHash: string, networkId: string): Promise<DepositInfo> {
    await delay(300);
    const cleanHash = txHash.trim();
    if (cleanHash.length < 16) {
      throw new Error('Enter a valid transaction hash (minimum 16 characters).');
    }
    const store = loadStore();
    if (store.usedTxHashes.includes(cleanHash.toLowerCase())) {
      throw new Error('This transaction hash has already been used.');
    }
    store.submittedTxHash = cleanHash;
    store.selectedNetworkId = networkId;
    store.depositStatus = 'pending_verification';
    saveStore(store);
    return this.fetchDepositInfo();
  },

  async fetchReferralStatus(): Promise<ReferralInfo> {
    await delay(80);
    const store = loadStore();
    const tgUser = getTelegramWebApp()?.initDataUnsafe?.user;
    const code = tgUser?.id ? `REF${tgUser.id}` : 'REF849201';
    return {
      verifiedCount: store.verifiedReferrals,
      requiredCount: REQUIRED_VERIFIED_REFERRALS,
      referralCode: code,
      referralLink: `https://t.me/${TELEGRAM_BOT_USERNAME}?start=${code}`,
    };
  },

  async fetchWithdrawalEligibility(): Promise<WithdrawalEligibility> {
    await delay(100);
    const store = loadStore();
    const isUnlocked = store.unlockedVia === 'deposit' || store.depositStatus === 'verified';
    const pendingWithdrawalUsdt = computePendingWithdrawalUsdt(store.withdrawals);

    return {
      isUnlocked,
      unlockedVia: isUnlocked ? 'deposit' : null,
      minimumWithdrawalUsdt: DEFAULT_MIN_WITHDRAWAL_USDT,
      availableWithdrawalUsdt: store.usdCreditBalance,
      pendingWithdrawalUsdt,
      supportedNetworks: ['USDT (TON)', 'USDT (TRC-20)', 'USDT (BEP-20)'],
    };
  },

  async submitWithdrawalRequest(payload: {
    amountUsdt: number;
    network: string;
    destinationAddress: string;
  }): Promise<{ eligibility: WithdrawalEligibility; record: WithdrawalRecord }> {
    await delay(340);
    const store = loadStore();
    const eligibility = await this.fetchWithdrawalEligibility();
    if (!eligibility.isUnlocked) {
      throw new Error('Withdrawals remain locked until $2 USDT verification completes.');
    }
    if (payload.amountUsdt < eligibility.minimumWithdrawalUsdt) {
      throw new Error(
        `Minimum withdrawal is ${eligibility.minimumWithdrawalUsdt.toFixed(2)} USDT.`,
      );
    }
    if (payload.amountUsdt > store.usdCreditBalance) {
      throw new Error('Insufficient available USD balance.');
    }
    if (payload.destinationAddress.trim().length < 12) {
      throw new Error('Enter a valid destination wallet address.');
    }

    store.usdCreditBalance = Number((store.usdCreditBalance - payload.amountUsdt).toFixed(6));
    const record: WithdrawalRecord = {
      id: `WD-${Date.now().toString().slice(-6)}`,
      amountUsdt: payload.amountUsdt,
      network: payload.network,
      destinationAddress: payload.destinationAddress.trim(),
      status: 'Pending',
      createdAt: new Date().toISOString(),
      note: 'Awaiting backend payout review',
    };
    store.withdrawals.unshift(record);
    saveStore(store);

    return {
      eligibility: await this.fetchWithdrawalEligibility(),
      record,
    };
  },

  async fetchWithdrawalHistory(): Promise<WithdrawalRecord[]> {
    await delay(80);
    const store = loadStore();
    return store.withdrawals;
  },
};

export function getActiveRocketFromState(mining: MiningState): RocketConfig {
  return getRocketById(mining.activeRocketId);
}
