import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { STORAGE_KEYS } from '../config/constants';
import { ROCKETS_CATALOG } from '../config/rockets';
import { useMining } from '../hooks/useMining';
import { useTelegram } from '../hooks/useTelegram';
import { apiClient } from '../services/api';
import { LiveMiningSnapshot } from '../services/mining';
import { getTelegramWebApp } from '../services/telegram';
import {
  AppSettings,
  ConnectionStatus,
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
  TabId,
  UserProfile,
  WithdrawalEligibility,
  WithdrawalRecord,
} from '../types';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface AppContextValue {
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  connectionStatus: ConnectionStatus;
  connectionError: string | null;
  isActionDisabled: boolean;
  isLoading: boolean;
  isSubmitting: boolean;

  user: UserProfile | null;
  mining: MiningState | null;
  energy: EnergyState | null;
  liveSnapshot: LiveMiningSnapshot;
  rockets: RocketConfig[];
  rocketPaymentConfig: RocketPaymentConfig | null;
  rocketPurchaseHistory: RocketPurchaseRecord[];
  selling: SellingConfig | null;
  sellingHistory: SellingRecord[];
  depositInfo: DepositInfo | null;
  referralInfo: ReferralInfo | null;
  withdrawalEligibility: WithdrawalEligibility | null;
  withdrawalHistory: WithdrawalRecord[];
  usdBalance: number;
  pendingWithdrawalUsdt: number;

  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;

  selectedUpgradeRocket: RocketConfig | null;
  setSelectedUpgradeRocket: (rocket: RocketConfig | null) => void;

  toast: ToastMessage | null;
  showToast: (type: ToastMessage['type'], message: string) => void;
  dismissToast: () => void;

  refreshAll: () => Promise<void>;
  toggleMining: () => Promise<void>;
  purchaseRocket: (payload: {
    rocketId: string;
    paymentMethod: RocketPaymentMethod;
    idempotencyKey: string;
    networkId?: string;
    txHash?: string;
  }) => Promise<boolean>;
  activateOwnedRocket: (rocketId: string) => Promise<boolean>;
  confirmTokenSale: (amountMusk: number) => Promise<boolean>;
  submitDepositTx: (txHash: string, networkId: string) => Promise<boolean>;
  submitWithdrawal: (payload: {
    amountUsdt: number;
    network: string;
    destinationAddress: string;
  }) => Promise<boolean>;
}

const DEFAULT_SETTINGS: AppSettings = {
  hapticsEnabled: true,
};

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTabState] = useState<TabId>('home');
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedUpgradeRocket, setSelectedUpgradeRocket] = useState<RocketConfig | null>(null);

  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [mining, setMining] = useState<MiningState | null>(null);
  const [energy, setEnergy] = useState<EnergyState | null>(null);
  const [rockets, setRockets] = useState<RocketConfig[]>(ROCKETS_CATALOG);
  const [rocketPaymentConfig, setRocketPaymentConfig] = useState<RocketPaymentConfig | null>(null);
  const [rocketPurchaseHistory, setRocketPurchaseHistory] = useState<RocketPurchaseRecord[]>([]);
  const [selling, setSelling] = useState<SellingConfig | null>(null);
  const [sellingHistory, setSellingHistory] = useState<SellingRecord[]>([]);
  const [depositInfo, setDepositInfo] = useState<DepositInfo | null>(null);
  const [referralInfo, setReferralInfo] = useState<ReferralInfo | null>(null);
  const [withdrawalEligibility, setWithdrawalEligibility] = useState<WithdrawalEligibility | null>(
    null,
  );
  const [withdrawalHistory, setWithdrawalHistory] = useState<WithdrawalRecord[]>([]);

  const [toast, setToast] = useState<ToastMessage | null>(null);

  const { haptic } = useTelegram(settings.hapticsEnabled);
  const liveSnapshot = useMining(mining, energy);

  const showToast = useCallback(
    (type: ToastMessage['type'], message: string) => {
      setToast({ id: Date.now(), type, message });
      if (type === 'success') haptic('success');
      else if (type === 'error') haptic('error');
    },
    [haptic],
  );

  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const setActiveTab = useCallback(
    (tab: TabId) => {
      setActiveTabState(tab);
      haptic('selection');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [haptic],
  );

  useEffect(() => {
    const tgBack = getTelegramWebApp()?.BackButton;
    if (!tgBack) return;

    const handleBack = () => {
      if (selectedUpgradeRocket) {
        setSelectedUpgradeRocket(null);
        return;
      }
      if (settingsOpen) {
        setSettingsOpen(false);
        return;
      }
      if (activeTab !== 'home') {
        setActiveTabState('home');
      }
    };

    const shouldShow = Boolean(selectedUpgradeRocket || settingsOpen || activeTab !== 'home');
    if (shouldShow) {
      tgBack.show();
      tgBack.onClick(handleBack);
    } else {
      tgBack.hide();
    }

    return () => {
      tgBack.offClick(handleBack);
    };
  }, [activeTab, settingsOpen, selectedUpgradeRocket]);

  const refreshAll = useCallback(async () => {
    setConnectionStatus('connecting');
    setConnectionError(null);

    try {
      const [
        profileData,
        miningData,
        energyData,
        rocketsData,
        paymentConfigData,
        purchaseHistoryData,
        sellingData,
        sellingHistoryData,
        depositData,
        referralData,
        eligibilityData,
        historyData,
      ] = await Promise.all([
        apiClient.fetchUserProfile(),
        apiClient.fetchMiningInfo(),
        apiClient.fetchEnergyStatus(),
        apiClient.fetchRockets(),
        apiClient.fetchRocketPaymentConfig(),
        apiClient.fetchRocketPurchaseHistory(),
        apiClient.fetchSellingInfo(),
        apiClient.fetchSellingHistory(),
        apiClient.fetchDepositInfo(),
        apiClient.fetchReferralStatus(),
        apiClient.fetchWithdrawalEligibility(),
        apiClient.fetchWithdrawalHistory(),
      ]);

      setUser(profileData);
      setMining(miningData);
      setEnergy(energyData);
      setRockets(rocketsData);
      setRocketPaymentConfig(paymentConfigData);
      setRocketPurchaseHistory(purchaseHistoryData);
      setSelling(sellingData);
      setSellingHistory(sellingHistoryData);
      setDepositInfo(depositData);
      setReferralInfo(referralData);
      setWithdrawalEligibility(eligibilityData);
      setWithdrawalHistory(historyData);
      setConnectionStatus('connected');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to connect to MUSK LABS backend.';
      setConnectionStatus('disconnected');
      setConnectionError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

  const toggleMining = useCallback(async () => {
    if (connectionStatus !== 'connected') {
      showToast('error', 'Backend is disconnected. Please reconnect first.');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await apiClient.toggleMiningStatus();
      setMining(res.mining);
      setEnergy(res.energy);
      haptic('medium');
      showToast(
        'info',
        res.mining.status === 'ACTIVE' ? 'Mining rig activated.' : 'Mining rig paused.',
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not update mining state.');
    } finally {
      setIsSubmitting(false);
    }
  }, [connectionStatus, haptic, showToast]);

  const purchaseRocket = useCallback(
    async (payload: {
      rocketId: string;
      paymentMethod: RocketPaymentMethod;
      idempotencyKey: string;
      networkId?: string;
      txHash?: string;
    }): Promise<boolean> => {
      if (connectionStatus !== 'connected') {
        showToast('error', 'Backend unavailable. Financial actions are disabled.');
        return false;
      }
      setIsSubmitting(true);
      try {
        const res = await apiClient.purchaseRocket(payload);

        if (res.purchase.status === 'Confirmed') {
          setMining(res.mining);
          setEnergy(res.energy);
          setUser((prev) => (prev ? { ...prev, level: res.userLevel } : prev));
        }

        // Refresh authoritative balances, mining rate, and ledger from backend
        const [freshMining, freshEnergy, freshSelling, freshEligibility, freshPurchases] =
          await Promise.all([
            apiClient.fetchMiningInfo(),
            apiClient.fetchEnergyStatus(),
            apiClient.fetchSellingInfo(),
            apiClient.fetchWithdrawalEligibility(),
            apiClient.fetchRocketPurchaseHistory(),
          ]);

        setMining(freshMining);
        setEnergy(freshEnergy);
        setSelling(freshSelling);
        setWithdrawalEligibility(freshEligibility);
        setRocketPurchaseHistory(freshPurchases);
        setUser((prev) => (prev ? { ...prev, level: res.userLevel } : prev));
        setSelectedUpgradeRocket(null);

        if (res.purchase.status === 'Confirmed') {
          setActiveTab('fly');
          showToast('success', `${res.purchase.rocketName} purchased and activated!`);
        } else {
          showToast(
            'info',
            `Purchase order ${res.purchase.id} submitted (${res.purchase.status}). Rocket activates once USDT payment is confirmed.`,
          );
        }
        return true;
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Rocket purchase failed.');
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [connectionStatus, setActiveTab, showToast],
  );

  const activateOwnedRocket = useCallback(
    async (rocketId: string): Promise<boolean> => {
      if (connectionStatus !== 'connected') {
        showToast('error', 'Backend unavailable. Cannot switch active rocket.');
        return false;
      }
      setIsSubmitting(true);
      try {
        const res = await apiClient.activateOwnedRocket(rocketId);
        setMining(res.mining);
        setEnergy(res.energy);
        setUser((prev) => (prev ? { ...prev, level: res.userLevel } : prev));
        setSelectedUpgradeRocket(null);
        setActiveTab('fly');
        const activated = rockets.find((r) => r.id === rocketId);
        showToast('success', `${activated?.name ?? 'Rocket'} is now active!`);
        return true;
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Failed to activate rocket.');
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [connectionStatus, rockets, setActiveTab, showToast],
  );

  const confirmTokenSale = useCallback(
    async (amountMusk: number): Promise<boolean> => {
      if (connectionStatus !== 'connected') {
        showToast('error', 'Backend unavailable. Token selling is disabled.');
        return false;
      }
      setIsSubmitting(true);
      try {
        const res = await apiClient.submitTokenSale(amountMusk);
        const [freshMining, freshSelling, freshSellHistory, freshEligibility] = await Promise.all([
          apiClient.fetchMiningInfo(),
          apiClient.fetchSellingInfo(),
          apiClient.fetchSellingHistory(),
          apiClient.fetchWithdrawalEligibility(),
        ]);
        setMining(freshMining);
        setSelling(freshSelling);
        setSellingHistory(freshSellHistory);
        setWithdrawalEligibility(freshEligibility);
        showToast(
          'success',
          `Sold ${res.soldMusk.toLocaleString('en-US')} MUSK. $${res.creditedUsd.toFixed(2)} USD credited to your balance.`,
        );
        return true;
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Token sale failed.');
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [connectionStatus, setActiveTab, showToast],
  );

  const submitDepositTx = useCallback(
    async (txHash: string, networkId: string): Promise<boolean> => {
      if (connectionStatus !== 'connected') {
        showToast('error', 'Backend unavailable. Deposit submission is disabled.');
        return false;
      }
      setIsSubmitting(true);
      try {
        const updatedDeposit = await apiClient.submitDepositTxHash(txHash, networkId);
        setDepositInfo(updatedDeposit);
        showToast(
          'info',
          'Verification tx hash submitted. After verification, $2 will be credited to your USD balance.',
        );
        return true;
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Failed to submit tx hash.');
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [connectionStatus, setActiveTab, showToast],
  );

  const submitWithdrawal = useCallback(
    async (payload: {
      amountUsdt: number;
      network: string;
      destinationAddress: string;
    }): Promise<boolean> => {
      if (connectionStatus !== 'connected') {
        showToast('error', 'Backend unavailable. Withdrawals are disabled.');
        return false;
      }
      setIsSubmitting(true);
      try {
        const res = await apiClient.submitWithdrawalRequest(payload);
        setWithdrawalEligibility(res.eligibility);
        setWithdrawalHistory((prev) => [res.record, ...prev]);
        setSelling((prev) =>
          prev ? { ...prev, usdCreditBalance: res.eligibility.availableWithdrawalUsdt } : prev,
        );
        showToast('success', `Withdrawal request ${res.record.id} submitted (${res.record.status}).`);
        return true;
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Withdrawal request failed.');
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [connectionStatus, setActiveTab, showToast],
  );

  const usdBalance = selling?.usdCreditBalance ?? withdrawalEligibility?.availableWithdrawalUsdt ?? 0;

  const pendingWithdrawalUsdt = useMemo(() => {
    if (typeof withdrawalEligibility?.pendingWithdrawalUsdt === 'number') {
      return withdrawalEligibility.pendingWithdrawalUsdt;
    }
    return withdrawalHistory.reduce((sum, item) => {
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
  }, [withdrawalEligibility?.pendingWithdrawalUsdt, withdrawalHistory]);

  const isActionDisabled = connectionStatus !== 'connected' || isSubmitting;

  const value = useMemo<AppContextValue>(
    () => ({
      activeTab,
      setActiveTab,
      connectionStatus,
      connectionError,
      isActionDisabled,
      isLoading,
      isSubmitting,
      user,
      mining,
      energy,
      liveSnapshot,
      rockets,
      rocketPaymentConfig,
      rocketPurchaseHistory,
      selling,
      sellingHistory,
      depositInfo,
      referralInfo,
      withdrawalEligibility,
      withdrawalHistory,
      usdBalance,
      pendingWithdrawalUsdt,
      settings,
      updateSettings,
      settingsOpen,
      setSettingsOpen,
      selectedUpgradeRocket,
      setSelectedUpgradeRocket,
      toast,
      showToast,
      dismissToast,
      refreshAll,
      toggleMining,
      purchaseRocket,
      activateOwnedRocket,
      confirmTokenSale,
      submitDepositTx,
      submitWithdrawal,
    }),
    [
      activeTab,
      setActiveTab,
      connectionStatus,
      connectionError,
      isActionDisabled,
      isLoading,
      isSubmitting,
      user,
      mining,
      energy,
      liveSnapshot,
      rockets,
      rocketPaymentConfig,
      rocketPurchaseHistory,
      selling,
      sellingHistory,
      depositInfo,
      referralInfo,
      withdrawalEligibility,
      withdrawalHistory,
      usdBalance,
      pendingWithdrawalUsdt,
      settings,
      updateSettings,
      settingsOpen,
      selectedUpgradeRocket,
      toast,
      showToast,
      dismissToast,
      refreshAll,
      toggleMining,
      purchaseRocket,
      activateOwnedRocket,
      confirmTokenSale,
      submitDepositTx,
      submitWithdrawal,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return ctx;
}
