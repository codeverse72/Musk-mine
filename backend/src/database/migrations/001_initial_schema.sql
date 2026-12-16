-- MUSK LABS Production PostgreSQL / Supabase Schema
-- All financial values use NUMERIC/DECIMAL (never floating-point).
-- All timestamps use TIMESTAMPTZ.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. users
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  telegram_id BIGINT NOT NULL UNIQUE,
  username TEXT,
  first_name TEXT NOT NULL,
  last_name TEXT,
  photo_url TEXT,
  level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
  account_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (account_status IN ('ACTIVE', 'BLOCKED', 'SUSPENDED', 'UNDER_REVIEW')),
  blocked_reason TEXT,
  referral_code TEXT NOT NULL UNIQUE,
  referred_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  withdrawal_unlocked BOOLEAN NOT NULL DEFAULT FALSE,
  withdrawal_unlocked_via TEXT CHECK (withdrawal_unlocked_via IN ('deposit', 'referrals') OR withdrawal_unlocked_via IS NULL),
  withdrawal_unlocked_at TIMESTAMPTZ,
  last_login_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_telegram_id ON users(telegram_id);
CREATE INDEX IF NOT EXISTS idx_users_referral_code ON users(referral_code);
CREATE INDEX IF NOT EXISTS idx_users_referred_by ON users(referred_by_user_id);

-- 2. user_sessions
CREATE TABLE IF NOT EXISTS user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at ON user_sessions(expires_at);

-- 3. rockets (authoritative catalog)
CREATE TABLE IF NOT EXISTS rockets (
  id TEXT PRIMARY KEY,
  display_order INTEGER NOT NULL UNIQUE,
  level INTEGER NOT NULL CHECK (level >= 1),
  name TEXT NOT NULL,
  tier_label TEXT NOT NULL,
  price_usdt NUMERIC(20, 6) NOT NULL CHECK (price_usdt >= 0),
  multiplier NUMERIC(10, 4) NOT NULL CHECK (multiplier > 0),
  mining_speed_per_min NUMERIC(20, 6) NOT NULL CHECK (mining_speed_per_min > 0),
  power_kw NUMERIC(20, 4) NOT NULL CHECK (power_kw > 0),
  energy_consumption_per_hour NUMERIC(20, 6) NOT NULL CHECK (energy_consumption_per_hour >= 0),
  required_level INTEGER NOT NULL DEFAULT 1,
  image_path TEXT,
  svg_variant TEXT,
  description TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. user_rockets (ownership history; never stacked)
CREATE TABLE IF NOT EXISTS user_rockets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rocket_id TEXT NOT NULL REFERENCES rockets(id),
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  acquired_via TEXT NOT NULL CHECK (acquired_via IN ('STARTER', 'PURCHASE', 'ADMIN_GRANT')),
  purchase_id UUID,
  activated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, rocket_id)
);
CREATE INDEX IF NOT EXISTS idx_user_rockets_user_id ON user_rockets(user_id);

-- 5. mining_sessions (authoritative mining state per user)
CREATE TABLE IF NOT EXISTS mining_sessions (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  active_rocket_id TEXT NOT NULL REFERENCES rockets(id),
  mining_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (mining_status IN ('ACTIVE', 'LOW_ENERGY', 'PAUSED', 'BLOCKED')),
  current_mining_rate_per_min NUMERIC(20, 6) NOT NULL CHECK (current_mining_rate_per_min >= 0),
  current_power_kw NUMERIC(20, 4) NOT NULL CHECK (current_power_kw >= 0),
  base_energy_consumed_wh NUMERIC(28, 6) NOT NULL DEFAULT 0 CHECK (base_energy_consumed_wh >= 0),
  mining_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_mining_settlement_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. mining_settlements (immutable audit of each interval settlement)
CREATE TABLE IF NOT EXISTS mining_settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rocket_id TEXT NOT NULL REFERENCES rockets(id),
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  active_seconds NUMERIC(20, 6) NOT NULL CHECK (active_seconds >= 0),
  mining_rate_per_min NUMERIC(20, 6) NOT NULL,
  musk_credited NUMERIC(28, 8) NOT NULL CHECK (musk_credited >= 0),
  energy_consumed_kwh NUMERIC(20, 6) NOT NULL CHECK (energy_consumed_kwh >= 0),
  energy_regenerated_kwh NUMERIC(20, 6) NOT NULL CHECK (energy_regenerated_kwh >= 0),
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mining_settlements_user_id ON mining_settlements(user_id, created_at DESC);

-- 7. energy_accounts
CREATE TABLE IF NOT EXISTS energy_accounts (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  energy_available_kwh NUMERIC(20, 6) NOT NULL CHECK (energy_available_kwh >= 0),
  energy_capacity_kwh NUMERIC(20, 6) NOT NULL CHECK (energy_capacity_kwh > 0),
  regeneration_per_hour_kwh NUMERIC(20, 6) NOT NULL CHECK (regeneration_per_hour_kwh >= 0),
  consumption_per_hour_kwh NUMERIC(20, 6) NOT NULL CHECK (consumption_per_hour_kwh >= 0),
  last_settled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_energy_within_capacity CHECK (energy_available_kwh <= energy_capacity_kwh)
);

-- 8. token_accounts (MUSK accounting)
CREATE TABLE IF NOT EXISTS token_accounts (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  total_mined_musk NUMERIC(28, 8) NOT NULL DEFAULT 0 CHECK (total_mined_musk >= 0),
  available_musk NUMERIC(28, 8) NOT NULL DEFAULT 0 CHECK (available_musk >= 0),
  sold_musk NUMERIC(28, 8) NOT NULL DEFAULT 0 CHECK (sold_musk >= 0),
  pending_musk NUMERIC(28, 8) NOT NULL DEFAULT 0 CHECK (pending_musk >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. usd_accounts (USD wallet accounting)
CREATE TABLE IF NOT EXISTS usd_accounts (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  wallet_balance_usd NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (wallet_balance_usd >= 0),
  withdrawable_balance_usd NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (withdrawable_balance_usd >= 0),
  reserved_withdrawal_usd NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (reserved_withdrawal_usd >= 0),
  total_earned_usd NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (total_earned_usd >= 0),
  total_deposited_usd NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (total_deposited_usd >= 0),
  total_withdrawn_usd NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (total_withdrawn_usd >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. wallet_transactions (token sales & wallet order summaries)
CREATE TABLE IF NOT EXISTS wallet_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('TOKEN_SALE', 'ROCKET_PURCHASE', 'DEPOSIT', 'WITHDRAWAL', 'VERIFICATION_CREDIT', 'ADMIN_ADJUSTMENT')),
  asset TEXT NOT NULL CHECK (asset IN ('MUSK', 'USD', 'USDT')),
  amount NUMERIC(28, 8) NOT NULL CHECK (amount >= 0),
  usd_equivalent NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (usd_equivalent >= 0),
  exchange_rate_version INTEGER,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'COMPLETED', 'FAILED', 'CANCELLED', 'REFUNDED')),
  idempotency_key TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_wallet_transactions_user_id ON wallet_transactions(user_id, created_at DESC);

-- 11. financial_ledger (APPEND-ONLY IMMUTABLE LEDGER)
CREATE TABLE IF NOT EXISTS financial_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN (
    'MINING_REWARD',
    'TOKEN_SALE',
    'ROCKET_PURCHASE',
    'DEPOSIT',
    'VERIFICATION_CREDIT',
    'WITHDRAWAL_RESERVATION',
    'WITHDRAWAL_RELEASE',
    'WITHDRAWAL_PAYOUT',
    'ADMIN_CREDIT',
    'ADMIN_DEBIT',
    'REFUND',
    'ADJUSTMENT'
  )),
  asset TEXT NOT NULL CHECK (asset IN ('MUSK', 'USD', 'USDT')),
  amount NUMERIC(28, 8) NOT NULL CHECK (amount > 0),
  direction TEXT NOT NULL CHECK (direction IN ('CREDIT', 'DEBIT')),
  balance_before NUMERIC(28, 8) NOT NULL CHECK (balance_before >= 0),
  balance_after NUMERIC(28, 8) NOT NULL CHECK (balance_after >= 0),
  related_order_id TEXT,
  idempotency_key TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_financial_ledger_user_created ON financial_ledger(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_financial_ledger_type ON financial_ledger(transaction_type);
CREATE UNIQUE INDEX IF NOT EXISTS uq_financial_ledger_idem_type_asset
  ON financial_ledger(user_id, transaction_type, asset, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- 12. rocket_purchases
CREATE TABLE IF NOT EXISTS rocket_purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  rocket_id TEXT NOT NULL REFERENCES rockets(id),
  rocket_name TEXT NOT NULL,
  price_usdt NUMERIC(20, 6) NOT NULL CHECK (price_usdt > 0),
  currency TEXT NOT NULL CHECK (currency IN ('USD', 'USDT')),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('usdt', 'usd_wallet')),
  network_id TEXT,
  tx_hash TEXT,
  status TEXT NOT NULL CHECK (status IN ('Pending', 'Confirmed', 'Failed', 'Refunded')),
  idempotency_key TEXT NOT NULL,
  note TEXT,
  confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_rocket_purchases_user_id ON rocket_purchases(user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_rocket_purchases_tx_hash
  ON rocket_purchases(network_id, tx_hash)
  WHERE tx_hash IS NOT NULL;

-- 13. deposits
CREATE TABLE IF NOT EXISTS deposits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  purpose TEXT NOT NULL DEFAULT 'VERIFICATION' CHECK (purpose IN ('VERIFICATION', 'WALLET_TOPUP')),
  network_id TEXT NOT NULL,
  token_contract TEXT NOT NULL,
  receiving_wallet TEXT NOT NULL,
  expected_amount_usdt NUMERIC(20, 6) NOT NULL CHECK (expected_amount_usdt > 0),
  actual_amount_usdt NUMERIC(20, 6),
  tx_hash TEXT,
  sender_address TEXT,
  confirmations INTEGER NOT NULL DEFAULT 0 CHECK (confirmations >= 0),
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'SUBMITTED', 'VERIFYING', 'CONFIRMED', 'REJECTED', 'EXPIRED')),
  rejection_reason TEXT,
  verified_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_deposits_user_id ON deposits(user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_deposits_network_tx_hash
  ON deposits(network_id, tx_hash)
  WHERE tx_hash IS NOT NULL;

-- 14. withdrawals
CREATE TABLE IF NOT EXISTS withdrawals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  amount_usdt NUMERIC(20, 6) NOT NULL CHECK (amount_usdt > 0),
  fee_usdt NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (fee_usdt >= 0),
  net_amount_usdt NUMERIC(20, 6) NOT NULL CHECK (net_amount_usdt > 0),
  network TEXT NOT NULL,
  destination_address TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'UNDER_REVIEW', 'APPROVED', 'PROCESSING', 'COMPLETED', 'REJECTED', 'FAILED', 'CANCELLED')),
  idempotency_key TEXT,
  tx_reference TEXT,
  note TEXT,
  reviewed_by_admin_id UUID,
  reviewed_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_withdrawals_user_id ON withdrawals(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_withdrawals_status ON withdrawals(status);

-- 15. referrals
CREATE TABLE IF NOT EXISTS referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  referred_user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  referred_telegram_id BIGINT NOT NULL UNIQUE,
  referral_code_used TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'VERIFIED', 'REJECTED', 'FRAUD_FLAGGED')),
  rejection_reason TEXT,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_no_self_referral CHECK (referrer_user_id <> referred_user_id)
);
CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals(referrer_user_id, status);

-- 16. referral_events
CREATE TABLE IF NOT EXISTS referral_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_id UUID NOT NULL REFERENCES referrals(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. verification_records
CREATE TABLE IF NOT EXISTS verification_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  unlocked_via TEXT NOT NULL CHECK (unlocked_via IN ('deposit', 'referrals')),
  deposit_id UUID REFERENCES deposits(id),
  verification_credit_awarded BOOLEAN NOT NULL DEFAULT FALSE,
  credit_amount_usd NUMERIC(20, 6) NOT NULL DEFAULT 0,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. economy_settings (versioned & auditable)
CREATE TABLE IF NOT EXISTS economy_settings (
  version INTEGER PRIMARY KEY,
  base_mining_rate NUMERIC(20, 6) NOT NULL DEFAULT 30,
  base_power_kw NUMERIC(20, 4) NOT NULL DEFAULT 1000000,
  musk_per_usd NUMERIC(20, 6) NOT NULL DEFAULT 10000,
  max_energy_kwh NUMERIC(20, 6) NOT NULL DEFAULT 1000000,
  energy_regeneration_kwh_per_hour NUMERIC(20, 6) NOT NULL DEFAULT 1000,
  energy_consumption_factor NUMERIC(12, 8) NOT NULL DEFAULT 0.01,
  minimum_token_sale_musk NUMERIC(20, 6) NOT NULL DEFAULT 100,
  minimum_withdrawal_usdt NUMERIC(20, 6) NOT NULL DEFAULT 5,
  withdrawal_fee_usdt NUMERIC(20, 6) NOT NULL DEFAULT 0,
  minimum_deposit_usdt NUMERIC(20, 6) NOT NULL DEFAULT 2,
  verification_deposit_usd NUMERIC(20, 6) NOT NULL DEFAULT 2,
  required_verified_referrals INTEGER NOT NULL DEFAULT 20,
  daily_token_issuance_limit NUMERIC(28, 8) NOT NULL DEFAULT 100000000,
  max_outstanding_liability_usd NUMERIC(20, 6) NOT NULL DEFAULT 100000,
  per_user_daily_mining_limit NUMERIC(28, 8) NOT NULL DEFAULT 10000000,
  reward_reserve_usd NUMERIC(20, 6) NOT NULL DEFAULT 10000,
  global_mining_paused BOOLEAN NOT NULL DEFAULT FALSE,
  emergency_withdrawal_paused BOOLEAN NOT NULL DEFAULT FALSE,
  rocket_purchase_paused BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by_admin_id UUID,
  change_reason TEXT,
  is_current BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. admin_users
CREATE TABLE IF NOT EXISTS admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('SUPER_ADMIN', 'ADMIN', 'SUPPORT', 'FINANCE', 'MODERATOR')),
  totp_secret TEXT,
  totp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 20. admin_sessions
CREATE TABLE IF NOT EXISTS admin_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 21. admin_audit_logs
CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES admin_users(id),
  admin_email TEXT NOT NULL,
  admin_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created ON admin_audit_logs(created_at DESC);

-- 22. idempotency_keys
CREATE TABLE IF NOT EXISTS idempotency_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope TEXT NOT NULL,
  key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  response_status INTEGER,
  response_body JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
  UNIQUE (scope, key)
);

-- 23. system_events
CREATE TABLE IF NOT EXISTS system_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('INFO', 'WARN', 'ERROR', 'CRITICAL')),
  message TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row Level Security on all tables so direct Supabase anon/authenticated API access is denied by default
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE rockets ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_rockets ENABLE ROW LEVEL SECURITY;
ALTER TABLE mining_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE mining_settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE energy_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE token_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE usd_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallet_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE financial_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE rocket_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE deposits ENABLE ROW LEVEL SECURITY;
ALTER TABLE withdrawals ENABLE ROW LEVEL SECURITY;
ALTER TABLE referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE referral_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE verification_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE economy_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_events ENABLE ROW LEVEL SECURITY;
