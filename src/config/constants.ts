export const APP_NAME = 'MUSK MINE';

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

export const API_BASE_URL = (env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

export const IS_MOCK_MODE = API_BASE_URL.length === 0;

export const TELEGRAM_BOT_USERNAME =
  (env.VITE_TELEGRAM_BOT_USERNAME || 'MuskMineBot').trim().replace(/^@/, '');

// Token conversion constants: 100 MUSK = $0.01 USD
export const SELL_RATE_MUSK_UNIT = 100;
export const SELL_RATE_USD_UNIT = 0.01;
export const USD_PER_MUSK = SELL_RATE_USD_UNIT / SELL_RATE_MUSK_UNIT; // 0.0001
export const MIN_SELL_MUSK = 10;

// Quick selection options for token selling
export const QUICK_SELL_AMOUNTS = [100, 500, 1000] as const;

// Mining economy defaults: 30 MUSK/min = 1,800 MUSK/hr = 43,200 MUSK/day
export const BASE_MINING_SPEED_PER_MINUTE = 30;
export const BASE_MINING_SPEED_PER_HOUR = BASE_MINING_SPEED_PER_MINUTE * 60;

// Virtual power economy default: 1,000,000 kW (1 GW) for Falcon Starter (1x)
export const BASE_VIRTUAL_POWER_KW = 1_000_000;
export const BASE_VIRTUAL_POWER_WATTS = BASE_VIRTUAL_POWER_KW * 1000;

// Energy configuration defaults (overridden by backend energy endpoint when connected)
export const DEFAULT_ENERGY_CONFIG = {
  maxEnergy: 1000,
  recoveryPerHour: 10,
  recoveryPerMinute: 10 / 60,
  consumptionPerHour: 15,
};

// Withdrawal unlock requirements
export const REQUIRED_DEPOSIT_USDT = 2;
export const REQUIRED_VERIFIED_REFERRALS = 20;
export const DEFAULT_MIN_WITHDRAWAL_USDT = 5;

export const STORAGE_KEYS = {
  MOCK_STATE: 'musk_mine_dev_state_v1',
  SETTINGS: 'musk_mine_settings_v1',
} as const;
