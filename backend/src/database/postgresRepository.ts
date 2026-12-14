import { Pool, PoolClient } from 'pg';
import { createDefaultEconomySettings, EconomySettings } from '../config/economy.js';
import { computeRocketDerivedStats, RocketDefinition } from '../config/rockets.js';
import {
  AdminAuditLogRecord,
  AdminSessionRecord,
  AdminUserRecord,
  DepositDbRecord,
  EnergyAccountRecord,
  FinancialLedgerRecord,
  MiningSessionRecord,
  MiningSettlementRecord,
  ReferralDbRecord,
  RocketPurchaseDbRecord,
  SystemEventRecord,
  TokenAccountRecord,
  UsdAccountRecord,
  UserRecord,
  UserRocketRecord,
  UserSessionRecord,
  VerificationDbRecord,
  WalletTransactionRecord,
  WithdrawalDbRecord,
} from '../types/domain.js';
import { D } from '../utils/decimal.js';
import { IdempotencyRecord, Repository, TxContext } from './repository.js';

function mapUser(row: Record<string, unknown>): UserRecord {
  return {
    id: String(row.id),
    telegramId: Number(row.telegram_id),
    username: row.username ? String(row.username) : null,
    firstName: String(row.first_name),
    lastName: row.last_name ? String(row.last_name) : null,
    photoUrl: row.photo_url ? String(row.photo_url) : null,
    level: Number(row.level),
    accountStatus: row.account_status as UserRecord['accountStatus'],
    blockedReason: row.blocked_reason ? String(row.blocked_reason) : null,
    referralCode: String(row.referral_code),
    referredByUserId: row.referred_by_user_id ? String(row.referred_by_user_id) : null,
    withdrawalUnlocked: Boolean(row.withdrawal_unlocked),
    withdrawalUnlockedVia: (row.withdrawal_unlocked_via as 'deposit' | 'referrals' | null) ?? null,
    withdrawalUnlockedAt: row.withdrawal_unlocked_at ? new Date(String(row.withdrawal_unlocked_at)) : null,
    lastLoginAt: new Date(String(row.last_login_at)),
    createdAt: new Date(String(row.created_at)),
    updatedAt: new Date(String(row.updated_at)),
  };
}

function mapEconomy(row: Record<string, unknown>): EconomySettings {
  return {
    version: Number(row.version),
    baseMiningRate: String(row.base_mining_rate),
    basePowerKw: String(row.base_power_kw),
    muskPerUsd: String(row.musk_per_usd),
    maxEnergyKwh: String(row.max_energy_kwh),
    energyRegenerationKwhPerHour: String(row.energy_regeneration_kwh_per_hour),
    energyConsumptionFactor: String(row.energy_consumption_factor),
    minimumTokenSaleMusk: String(row.minimum_token_sale_musk),
    minimumWithdrawalUsdt: String(row.minimum_withdrawal_usdt),
    withdrawalFeeUsdt: String(row.withdrawal_fee_usdt),
    minimumDepositUsdt: String(row.minimum_deposit_usdt),
    verificationDepositUsd: String(row.verification_deposit_usd),
    requiredVerifiedReferrals: Number(row.required_verified_referrals),
    dailyTokenIssuanceLimit: String(row.daily_token_issuance_limit),
    maxOutstandingLiabilityUsd: String(row.max_outstanding_liability_usd),
    perUserDailyMiningLimit: String(row.per_user_daily_mining_limit),
    rewardReserveUsd: String(row.reward_reserve_usd),
    globalMiningPaused: Boolean(row.global_mining_paused),
    emergencyWithdrawalPaused: Boolean(row.emergency_withdrawal_paused),
    rocketPurchasePaused: Boolean(row.rocket_purchase_paused),
    updatedByAdminId: row.updated_by_admin_id ? String(row.updated_by_admin_id) : null,
    changeReason: row.change_reason ? String(row.change_reason) : null,
    isCurrent: Boolean(row.is_current),
    createdAt: new Date(String(row.created_at)),
  };
}

function mapRocket(row: Record<string, unknown>): RocketDefinition {
  const derived = computeRocketDerivedStats(String(row.multiplier));
  return {
    id: String(row.id),
    displayOrder: Number(row.display_order),
    level: Number(row.level),
    name: String(row.name),
    tierLabel: String(row.tier_label),
    priceUsd: String(row.price_usdt),
    multiplier: String(row.multiplier),
    miningSpeedPerMin: String(row.mining_speed_per_min),
    miningSpeedPerHour: derived.miningSpeedPerHour.toString(),
    powerKw: String(row.power_kw),
    powerWatts: derived.powerWatts.toString(),
    energyConsumptionPerHourKwh: String(row.energy_consumption_per_hour),
    requiredLevel: Number(row.required_level),
    imagePath: row.image_path ? String(row.image_path) : undefined,
    svgVariant: (row.svg_variant as 'starship_explorer' | 'mars_pioneer' | undefined) ?? undefined,
    description: String(row.description),
    isActive: Boolean(row.is_active),
  };
}

function mapMiningSession(row: Record<string, unknown>): MiningSessionRecord {
  return {
    userId: String(row.user_id),
    activeRocketId: String(row.active_rocket_id),
    miningStatus: row.mining_status as MiningSessionRecord['miningStatus'],
    currentMiningRatePerMin: String(row.current_mining_rate_per_min),
    currentPowerKw: String(row.current_power_kw),
    baseEnergyConsumedWh: String(row.base_energy_consumed_wh),
    miningStartedAt: new Date(String(row.mining_started_at)),
    lastMiningSettlementAt: new Date(String(row.last_mining_settlement_at)),
    updatedAt: new Date(String(row.updated_at)),
  };
}

function mapEnergy(row: Record<string, unknown>): EnergyAccountRecord {
  return {
    userId: String(row.user_id),
    energyAvailableKwh: String(row.energy_available_kwh),
    energyCapacityKwh: String(row.energy_capacity_kwh),
    regenerationPerHourKwh: String(row.regeneration_per_hour_kwh),
    consumptionPerHourKwh: String(row.consumption_per_hour_kwh),
    lastSettledAt: new Date(String(row.last_settled_at)),
    updatedAt: new Date(String(row.updated_at)),
  };
}

function mapTokenAccount(row: Record<string, unknown>): TokenAccountRecord {
  return {
    userId: String(row.user_id),
    totalMinedMusk: String(row.total_mined_musk),
    availableMusk: String(row.available_musk),
    soldMusk: String(row.sold_musk),
    pendingMusk: String(row.pending_musk),
    updatedAt: new Date(String(row.updated_at)),
  };
}

function mapUsdAccount(row: Record<string, unknown>): UsdAccountRecord {
  return {
    userId: String(row.user_id),
    walletBalanceUsd: String(row.wallet_balance_usd),
    withdrawableBalanceUsd: String(row.withdrawable_balance_usd),
    reservedWithdrawalUsd: String(row.reserved_withdrawal_usd),
    totalEarnedUsd: String(row.total_earned_usd),
    totalDepositedUsd: String(row.total_deposited_usd),
    totalWithdrawnUsd: String(row.total_withdrawn_usd),
    updatedAt: new Date(String(row.updated_at)),
  };
}

function mapLedger(row: Record<string, unknown>): FinancialLedgerRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    transactionType: row.transaction_type as FinancialLedgerRecord['transactionType'],
    asset: row.asset as FinancialLedgerRecord['asset'],
    amount: String(row.amount),
    direction: row.direction as FinancialLedgerRecord['direction'],
    balanceBefore: String(row.balance_before),
    balanceAfter: String(row.balance_after),
    relatedOrderId: row.related_order_id ? String(row.related_order_id) : null,
    idempotencyKey: row.idempotency_key ? String(row.idempotency_key) : null,
    metadata: (row.metadata as Record<string, unknown>) ?? {},
    createdAt: new Date(String(row.created_at)),
  };
}

function mapRocketPurchase(row: Record<string, unknown>): RocketPurchaseDbRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    rocketId: String(row.rocket_id),
    rocketName: String(row.rocket_name),
    priceUsdt: String(row.price_usdt),
    currency: row.currency as 'USD' | 'USDT',
    paymentMethod: row.payment_method as RocketPurchaseDbRecord['paymentMethod'],
    networkId: row.network_id ? String(row.network_id) : null,
    txHash: row.tx_hash ? String(row.tx_hash) : null,
    status: row.status as RocketPurchaseDbRecord['status'],
    idempotencyKey: String(row.idempotency_key),
    note: row.note ? String(row.note) : null,
    confirmedAt: row.confirmed_at ? new Date(String(row.confirmed_at)) : null,
    createdAt: new Date(String(row.created_at)),
    updatedAt: new Date(String(row.updated_at)),
  };
}

function mapDeposit(row: Record<string, unknown>): DepositDbRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    purpose: row.purpose as DepositDbRecord['purpose'],
    networkId: String(row.network_id),
    tokenContract: String(row.token_contract),
    receivingWallet: String(row.receiving_wallet),
    expectedAmountUsdt: String(row.expected_amount_usdt),
    actualAmountUsdt: row.actual_amount_usdt ? String(row.actual_amount_usdt) : null,
    txHash: row.tx_hash ? String(row.tx_hash) : null,
    senderAddress: row.sender_address ? String(row.sender_address) : null,
    confirmations: Number(row.confirmations),
    status: row.status as DepositDbRecord['status'],
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
    verifiedAt: row.verified_at ? new Date(String(row.verified_at)) : null,
    expiresAt: row.expires_at ? new Date(String(row.expires_at)) : null,
    createdAt: new Date(String(row.created_at)),
    updatedAt: new Date(String(row.updated_at)),
  };
}

function mapWithdrawal(row: Record<string, unknown>): WithdrawalDbRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    amountUsdt: String(row.amount_usdt),
    feeUsdt: String(row.fee_usdt),
    netAmountUsdt: String(row.net_amount_usdt),
    network: String(row.network),
    destinationAddress: String(row.destination_address),
    status: row.status as WithdrawalDbRecord['status'],
    idempotencyKey: row.idempotency_key ? String(row.idempotency_key) : null,
    txReference: row.tx_reference ? String(row.tx_reference) : null,
    note: row.note ? String(row.note) : null,
    reviewedByAdminId: row.reviewed_by_admin_id ? String(row.reviewed_by_admin_id) : null,
    reviewedAt: row.reviewed_at ? new Date(String(row.reviewed_at)) : null,
    completedAt: row.completed_at ? new Date(String(row.completed_at)) : null,
    createdAt: new Date(String(row.created_at)),
    updatedAt: new Date(String(row.updated_at)),
  };
}

function mapReferral(row: Record<string, unknown>): ReferralDbRecord {
  return {
    id: String(row.id),
    referrerUserId: String(row.referrer_user_id),
    referredUserId: String(row.referred_user_id),
    referredTelegramId: Number(row.referred_telegram_id),
    referralCodeUsed: String(row.referral_code_used),
    status: row.status as ReferralDbRecord['status'],
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
    verifiedAt: row.verified_at ? new Date(String(row.verified_at)) : null,
    createdAt: new Date(String(row.created_at)),
  };
}

function mapAdmin(row: Record<string, unknown>): AdminUserRecord {
  return {
    id: String(row.id),
    email: String(row.email),
    passwordHash: String(row.password_hash),
    role: row.role as AdminUserRecord['role'],
    totpSecret: row.totp_secret ? String(row.totp_secret) : null,
    totpEnabled: Boolean(row.totp_enabled),
    isActive: Boolean(row.is_active),
    lastLoginAt: row.last_login_at ? new Date(String(row.last_login_at)) : null,
    createdAt: new Date(String(row.created_at)),
    updatedAt: new Date(String(row.updated_at)),
  };
}

export class PostgresRepository implements Repository {
  public readonly kind = 'postgres' as const;

  constructor(private readonly pool: Pool) {}

  public async withTransaction<T>(fn: (tx: TxContext) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(this.createTx(client));
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  public async read<T>(fn: (tx: TxContext) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      return await fn(this.createTx(client));
    } finally {
      client.release();
    }
  }

  private createTx(client: PoolClient): TxContext {
    const lock = (forUpdate?: boolean) => (forUpdate ? ' FOR UPDATE' : '');

    return {
      now: async () => {
        const res = await client.query<{ now: Date }>('SELECT NOW() AS now');
        return new Date(res.rows[0].now);
      },

      findUserById: async (id, forUpdate) => {
        const res = await client.query(`SELECT * FROM users WHERE id = $1${lock(forUpdate)}`, [id]);
        return res.rows[0] ? mapUser(res.rows[0]) : null;
      },

      findUserByTelegramId: async (telegramId, forUpdate) => {
        const res = await client.query(
          `SELECT * FROM users WHERE telegram_id = $1${lock(forUpdate)}`,
          [telegramId],
        );
        return res.rows[0] ? mapUser(res.rows[0]) : null;
      },

      findUserByReferralCode: async (code) => {
        const res = await client.query(
          'SELECT * FROM users WHERE UPPER(referral_code) = UPPER($1)',
          [code.trim()],
        );
        return res.rows[0] ? mapUser(res.rows[0]) : null;
      },

      createUser: async (input) => {
        const res = await client.query(
          `INSERT INTO users (
            telegram_id, username, first_name, last_name, photo_url, level,
            account_status, blocked_reason, referral_code, referred_by_user_id,
            withdrawal_unlocked, withdrawal_unlocked_via, withdrawal_unlocked_at, last_login_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
          RETURNING *`,
          [
            input.telegramId,
            input.username,
            input.firstName,
            input.lastName,
            input.photoUrl,
            input.level,
            input.accountStatus,
            input.blockedReason,
            input.referralCode,
            input.referredByUserId,
            input.withdrawalUnlocked,
            input.withdrawalUnlockedVia,
            input.withdrawalUnlockedAt,
            input.lastLoginAt,
          ],
        );
        return mapUser(res.rows[0]);
      },

      updateUser: async (id, patch) => {
        const existingRes = await client.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [id]);
        if (!existingRes.rows[0]) throw new Error(`User ${id} not found`);
        const cur = mapUser(existingRes.rows[0]);
        const merged = { ...cur, ...patch };
        const res = await client.query(
          `UPDATE users SET
            username = $2, first_name = $3, last_name = $4, photo_url = $5,
            level = $6, account_status = $7, blocked_reason = $8,
            withdrawal_unlocked = $9, withdrawal_unlocked_via = $10,
            withdrawal_unlocked_at = $11, last_login_at = $12, updated_at = NOW()
          WHERE id = $1 RETURNING *`,
          [
            id,
            merged.username,
            merged.firstName,
            merged.lastName,
            merged.photoUrl,
            merged.level,
            merged.accountStatus,
            merged.blockedReason,
            merged.withdrawalUnlocked,
            merged.withdrawalUnlockedVia,
            merged.withdrawalUnlockedAt,
            merged.lastLoginAt,
          ],
        );
        return mapUser(res.rows[0]);
      },

      listUsers: async ({ search, status, limit, offset }) => {
        const conditions: string[] = [];
        const params: unknown[] = [];
        if (status) {
          params.push(status);
          conditions.push(`account_status = $${params.length}`);
        }
        if (search) {
          params.push(`%${search}%`);
          const p = `$${params.length}`;
          conditions.push(`(CAST(id AS TEXT) ILIKE ${p} OR CAST(telegram_id AS TEXT) ILIKE ${p} OR COALESCE(username, '') ILIKE ${p} OR first_name ILIKE ${p})`);
        }
        const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
        const countRes = await client.query<{ cnt: string }>(
          `SELECT COUNT(*) AS cnt FROM users ${where}`,
          params,
        );
        const listRes = await client.query(
          `SELECT * FROM users ${where} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
          [...params, limit, offset],
        );
        return {
          total: Number(countRes.rows[0].cnt),
          items: listRes.rows.map(mapUser),
        };
      },

      createUserSession: async (input) => {
        const res = await client.query(
          `INSERT INTO user_sessions (user_id, token_hash, expires_at, revoked_at, ip_address, user_agent)
           VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
          [input.userId, input.tokenHash, input.expiresAt, input.revokedAt, input.ipAddress, input.userAgent],
        );
        const r = res.rows[0];
        return {
          id: String(r.id),
          userId: String(r.user_id),
          tokenHash: String(r.token_hash),
          expiresAt: new Date(String(r.expires_at)),
          revokedAt: r.revoked_at ? new Date(String(r.revoked_at)) : null,
          ipAddress: r.ip_address ? String(r.ip_address) : null,
          userAgent: r.user_agent ? String(r.user_agent) : null,
          createdAt: new Date(String(r.created_at)),
        };
      },

      findUserSessionByTokenHash: async (tokenHash) => {
        const res = await client.query('SELECT * FROM user_sessions WHERE token_hash = $1', [tokenHash]);
        const r = res.rows[0];
        if (!r) return null;
        return {
          id: String(r.id),
          userId: String(r.user_id),
          tokenHash: String(r.token_hash),
          expiresAt: new Date(String(r.expires_at)),
          revokedAt: r.revoked_at ? new Date(String(r.revoked_at)) : null,
          ipAddress: r.ip_address ? String(r.ip_address) : null,
          userAgent: r.user_agent ? String(r.user_agent) : null,
          createdAt: new Date(String(r.created_at)),
        };
      },

      revokeUserSession: async (tokenHash) => {
        await client.query(
          'UPDATE user_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL',
          [tokenHash],
        );
      },

      getCurrentEconomy: async (forUpdate) => {
        const res = await client.query(
          `SELECT * FROM economy_settings WHERE is_current = TRUE ORDER BY version DESC LIMIT 1${lock(forUpdate)}`,
        );
        if (!res.rows[0]) return createDefaultEconomySettings();
        return mapEconomy(res.rows[0]);
      },

      insertEconomyVersion: async (input) => {
        await client.query('UPDATE economy_settings SET is_current = FALSE WHERE is_current = TRUE');
        const res = await client.query(
          `INSERT INTO economy_settings (
            version, base_mining_rate, base_power_kw, musk_per_usd, max_energy_kwh,
            energy_regeneration_kwh_per_hour, energy_consumption_factor,
            minimum_token_sale_musk, minimum_withdrawal_usdt, withdrawal_fee_usdt,
            minimum_deposit_usdt, verification_deposit_usd, required_verified_referrals,
            daily_token_issuance_limit, max_outstanding_liability_usd, per_user_daily_mining_limit,
            reward_reserve_usd, global_mining_paused, emergency_withdrawal_paused,
            rocket_purchase_paused, updated_by_admin_id, change_reason, is_current
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,TRUE)
          RETURNING *`,
          [
            input.version,
            input.baseMiningRate,
            input.basePowerKw,
            input.muskPerUsd,
            input.maxEnergyKwh,
            input.energyRegenerationKwhPerHour,
            input.energyConsumptionFactor,
            input.minimumTokenSaleMusk,
            input.minimumWithdrawalUsdt,
            input.withdrawalFeeUsdt,
            input.minimumDepositUsdt,
            input.verificationDepositUsd,
            input.requiredVerifiedReferrals,
            input.dailyTokenIssuanceLimit,
            input.maxOutstandingLiabilityUsd,
            input.perUserDailyMiningLimit,
            input.rewardReserveUsd,
            input.globalMiningPaused,
            input.emergencyWithdrawalPaused,
            input.rocketPurchasePaused,
            input.updatedByAdminId ?? null,
            input.changeReason ?? null,
          ],
        );
        return mapEconomy(res.rows[0]);
      },

      listRockets: async () => {
        const res = await client.query(
          'SELECT * FROM rockets WHERE is_active = TRUE ORDER BY display_order ASC',
        );
        return res.rows.map(mapRocket);
      },

      getRocketById: async (id) => {
        const res = await client.query('SELECT * FROM rockets WHERE id = $1', [id]);
        return res.rows[0] ? mapRocket(res.rows[0]) : null;
      },

      listUserRockets: async (userId) => {
        const res = await client.query(
          'SELECT * FROM user_rockets WHERE user_id = $1 ORDER BY created_at ASC',
          [userId],
        );
        return res.rows.map((r) => ({
          id: String(r.id),
          userId: String(r.user_id),
          rocketId: String(r.rocket_id),
          isActive: Boolean(r.is_active),
          acquiredVia: r.acquired_via as UserRocketRecord['acquiredVia'],
          purchaseId: r.purchase_id ? String(r.purchase_id) : null,
          activatedAt: r.activated_at ? new Date(String(r.activated_at)) : null,
          createdAt: new Date(String(r.created_at)),
        }));
      },

      upsertUserRocket: async (input) => {
        const res = await client.query(
          `INSERT INTO user_rockets (user_id, rocket_id, is_active, acquired_via, purchase_id, activated_at)
           VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (user_id, rocket_id) DO UPDATE SET
             is_active = EXCLUDED.is_active,
             activated_at = COALESCE(EXCLUDED.activated_at, user_rockets.activated_at),
             purchase_id = COALESCE(EXCLUDED.purchase_id, user_rockets.purchase_id)
           RETURNING *`,
          [
            input.userId,
            input.rocketId,
            input.isActive,
            input.acquiredVia,
            input.purchaseId,
            input.activatedAt,
          ],
        );
        const r = res.rows[0];
        return {
          id: String(r.id),
          userId: String(r.user_id),
          rocketId: String(r.rocket_id),
          isActive: Boolean(r.is_active),
          acquiredVia: r.acquired_via as UserRocketRecord['acquiredVia'],
          purchaseId: r.purchase_id ? String(r.purchase_id) : null,
          activatedAt: r.activated_at ? new Date(String(r.activated_at)) : null,
          createdAt: new Date(String(r.created_at)),
        };
      },

      deactivateAllUserRockets: async (userId) => {
        await client.query('UPDATE user_rockets SET is_active = FALSE WHERE user_id = $1', [userId]);
      },

      getMiningSession: async (userId, forUpdate) => {
        const res = await client.query(
          `SELECT * FROM mining_sessions WHERE user_id = $1${lock(forUpdate)}`,
          [userId],
        );
        return res.rows[0] ? mapMiningSession(res.rows[0]) : null;
      },

      upsertMiningSession: async (record) => {
        const res = await client.query(
          `INSERT INTO mining_sessions (
            user_id, active_rocket_id, mining_status, current_mining_rate_per_min,
            current_power_kw, base_energy_consumed_wh, mining_started_at, last_mining_settlement_at, updated_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())
          ON CONFLICT (user_id) DO UPDATE SET
            active_rocket_id = EXCLUDED.active_rocket_id,
            mining_status = EXCLUDED.mining_status,
            current_mining_rate_per_min = EXCLUDED.current_mining_rate_per_min,
            current_power_kw = EXCLUDED.current_power_kw,
            base_energy_consumed_wh = EXCLUDED.base_energy_consumed_wh,
            mining_started_at = EXCLUDED.mining_started_at,
            last_mining_settlement_at = EXCLUDED.last_mining_settlement_at,
            updated_at = NOW()
          RETURNING *`,
          [
            record.userId,
            record.activeRocketId,
            record.miningStatus,
            record.currentMiningRatePerMin,
            record.currentPowerKw,
            record.baseEnergyConsumedWh,
            record.miningStartedAt,
            record.lastMiningSettlementAt,
          ],
        );
        return mapMiningSession(res.rows[0]);
      },

      insertMiningSettlement: async (input) => {
        const res = await client.query(
          `INSERT INTO mining_settlements (
            user_id, rocket_id, period_start, period_end, active_seconds,
            mining_rate_per_min, musk_credited, energy_consumed_kwh, energy_regenerated_kwh, reason
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
          [
            input.userId,
            input.rocketId,
            input.periodStart,
            input.periodEnd,
            input.activeSeconds,
            input.miningRatePerMin,
            input.muskCredited,
            input.energyConsumedKwh,
            input.energyRegeneratedKwh,
            input.reason,
          ],
        );
        const r = res.rows[0];
        return {
          id: String(r.id),
          userId: String(r.user_id),
          rocketId: String(r.rocket_id),
          periodStart: new Date(String(r.period_start)),
          periodEnd: new Date(String(r.period_end)),
          activeSeconds: String(r.active_seconds),
          miningRatePerMin: String(r.mining_rate_per_min),
          muskCredited: String(r.musk_credited),
          energyConsumedKwh: String(r.energy_consumed_kwh),
          energyRegeneratedKwh: String(r.energy_regenerated_kwh),
          reason: String(r.reason),
          createdAt: new Date(String(r.created_at)),
        };
      },

      getTodayGlobalMinedMusk: async (now) => {
        const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
        const res = await client.query<{ total: string }>(
          'SELECT COALESCE(SUM(musk_credited), 0) AS total FROM mining_settlements WHERE created_at >= $1',
          [start],
        );
        return String(res.rows[0].total);
      },

      getTodayUserMinedMusk: async (userId, now) => {
        const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
        const res = await client.query<{ total: string }>(
          'SELECT COALESCE(SUM(musk_credited), 0) AS total FROM mining_settlements WHERE user_id = $1 AND created_at >= $2',
          [userId, start],
        );
        return String(res.rows[0].total);
      },

      getEnergyAccount: async (userId, forUpdate) => {
        const res = await client.query(
          `SELECT * FROM energy_accounts WHERE user_id = $1${lock(forUpdate)}`,
          [userId],
        );
        return res.rows[0] ? mapEnergy(res.rows[0]) : null;
      },

      upsertEnergyAccount: async (record) => {
        const res = await client.query(
          `INSERT INTO energy_accounts (
            user_id, energy_available_kwh, energy_capacity_kwh,
            regeneration_per_hour_kwh, consumption_per_hour_kwh, last_settled_at, updated_at
          ) VALUES ($1,$2,$3,$4,$5,$6,NOW())
          ON CONFLICT (user_id) DO UPDATE SET
            energy_available_kwh = EXCLUDED.energy_available_kwh,
            energy_capacity_kwh = EXCLUDED.energy_capacity_kwh,
            regeneration_per_hour_kwh = EXCLUDED.regeneration_per_hour_kwh,
            consumption_per_hour_kwh = EXCLUDED.consumption_per_hour_kwh,
            last_settled_at = EXCLUDED.last_settled_at,
            updated_at = NOW()
          RETURNING *`,
          [
            record.userId,
            record.energyAvailableKwh,
            record.energyCapacityKwh,
            record.regenerationPerHourKwh,
            record.consumptionPerHourKwh,
            record.lastSettledAt,
          ],
        );
        return mapEnergy(res.rows[0]);
      },

      getTokenAccount: async (userId, forUpdate) => {
        const res = await client.query(
          `SELECT * FROM token_accounts WHERE user_id = $1${lock(forUpdate)}`,
          [userId],
        );
        return res.rows[0] ? mapTokenAccount(res.rows[0]) : null;
      },

      upsertTokenAccount: async (record) => {
        const res = await client.query(
          `INSERT INTO token_accounts (user_id, total_mined_musk, available_musk, sold_musk, pending_musk, updated_at)
           VALUES ($1,$2,$3,$4,$5,NOW())
           ON CONFLICT (user_id) DO UPDATE SET
             total_mined_musk = EXCLUDED.total_mined_musk,
             available_musk = EXCLUDED.available_musk,
             sold_musk = EXCLUDED.sold_musk,
             pending_musk = EXCLUDED.pending_musk,
             updated_at = NOW()
           RETURNING *`,
          [record.userId, record.totalMinedMusk, record.availableMusk, record.soldMusk, record.pendingMusk],
        );
        return mapTokenAccount(res.rows[0]);
      },

      getTotalOutstandingMusk: async () => {
        const res = await client.query<{ total: string }>(
          'SELECT COALESCE(SUM(available_musk + pending_musk), 0) AS total FROM token_accounts',
        );
        return String(res.rows[0].total);
      },

      getUsdAccount: async (userId, forUpdate) => {
        const res = await client.query(
          `SELECT * FROM usd_accounts WHERE user_id = $1${lock(forUpdate)}`,
          [userId],
        );
        return res.rows[0] ? mapUsdAccount(res.rows[0]) : null;
      },

      upsertUsdAccount: async (record) => {
        const res = await client.query(
          `INSERT INTO usd_accounts (
            user_id, wallet_balance_usd, withdrawable_balance_usd, reserved_withdrawal_usd,
            total_earned_usd, total_deposited_usd, total_withdrawn_usd, updated_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,NOW())
          ON CONFLICT (user_id) DO UPDATE SET
            wallet_balance_usd = EXCLUDED.wallet_balance_usd,
            withdrawable_balance_usd = EXCLUDED.withdrawable_balance_usd,
            reserved_withdrawal_usd = EXCLUDED.reserved_withdrawal_usd,
            total_earned_usd = EXCLUDED.total_earned_usd,
            total_deposited_usd = EXCLUDED.total_deposited_usd,
            total_withdrawn_usd = EXCLUDED.total_withdrawn_usd,
            updated_at = NOW()
          RETURNING *`,
          [
            record.userId,
            record.walletBalanceUsd,
            record.withdrawableBalanceUsd,
            record.reservedWithdrawalUsd,
            record.totalEarnedUsd,
            record.totalDepositedUsd,
            record.totalWithdrawnUsd,
          ],
        );
        return mapUsdAccount(res.rows[0]);
      },

      appendLedger: async (input) => {
        const res = await client.query(
          `INSERT INTO financial_ledger (
            user_id, transaction_type, asset, amount, direction,
            balance_before, balance_after, related_order_id, idempotency_key, metadata
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
          [
            input.userId,
            input.transactionType,
            input.asset,
            input.amount,
            input.direction,
            input.balanceBefore,
            input.balanceAfter,
            input.relatedOrderId,
            input.idempotencyKey,
            JSON.stringify(input.metadata ?? {}),
          ],
        );
        return mapLedger(res.rows[0]);
      },

      listLedgerEntries: async ({ userId, transactionType, limit, offset }) => {
        const conditions: string[] = [];
        const params: unknown[] = [];
        if (userId) {
          params.push(userId);
          conditions.push(`user_id = $${params.length}`);
        }
        if (transactionType) {
          params.push(transactionType);
          conditions.push(`transaction_type = $${params.length}`);
        }
        const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
        const countRes = await client.query<{ cnt: string }>(
          `SELECT COUNT(*) AS cnt FROM financial_ledger ${where}`,
          params,
        );
        const listRes = await client.query(
          `SELECT * FROM financial_ledger ${where} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
          [...params, limit, offset],
        );
        return {
          total: Number(countRes.rows[0].cnt),
          items: listRes.rows.map(mapLedger),
        };
      },

      insertWalletTransaction: async (input) => {
        const res = await client.query(
          `INSERT INTO wallet_transactions (
            user_id, kind, asset, amount, usd_equivalent, exchange_rate_version, status, idempotency_key, metadata
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
          [
            input.userId,
            input.kind,
            input.asset,
            input.amount,
            input.usdEquivalent,
            input.exchangeRateVersion,
            input.status,
            input.idempotencyKey,
            JSON.stringify(input.metadata ?? {}),
          ],
        );
        const r = res.rows[0];
        return {
          id: String(r.id),
          userId: String(r.user_id),
          kind: r.kind as WalletTransactionRecord['kind'],
          asset: r.asset as WalletTransactionRecord['asset'],
          amount: String(r.amount),
          usdEquivalent: String(r.usd_equivalent),
          exchangeRateVersion: r.exchange_rate_version ? Number(r.exchange_rate_version) : null,
          status: r.status as WalletTransactionRecord['status'],
          idempotencyKey: r.idempotency_key ? String(r.idempotency_key) : null,
          metadata: (r.metadata as Record<string, unknown>) ?? {},
          createdAt: new Date(String(r.created_at)),
        };
      },

      listWalletTransactions: async (userId, limit, offset) => {
        const res = await client.query(
          'SELECT * FROM wallet_transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3',
          [userId, limit, offset],
        );
        return res.rows.map((r) => ({
          id: String(r.id),
          userId: String(r.user_id),
          kind: r.kind as WalletTransactionRecord['kind'],
          asset: r.asset as WalletTransactionRecord['asset'],
          amount: String(r.amount),
          usdEquivalent: String(r.usd_equivalent),
          exchangeRateVersion: r.exchange_rate_version ? Number(r.exchange_rate_version) : null,
          status: r.status as WalletTransactionRecord['status'],
          idempotencyKey: r.idempotency_key ? String(r.idempotency_key) : null,
          metadata: (r.metadata as Record<string, unknown>) ?? {},
          createdAt: new Date(String(r.created_at)),
        }));
      },

      findRocketPurchaseByIdempotency: async (userId, idempotencyKey) => {
        const res = await client.query(
          'SELECT * FROM rocket_purchases WHERE user_id = $1 AND idempotency_key = $2',
          [userId, idempotencyKey],
        );
        return res.rows[0] ? mapRocketPurchase(res.rows[0]) : null;
      },

      findRocketPurchaseByTxHash: async (networkId, txHash) => {
        const res = await client.query(
          'SELECT * FROM rocket_purchases WHERE network_id = $1 AND LOWER(tx_hash) = LOWER($2)',
          [networkId, txHash],
        );
        return res.rows[0] ? mapRocketPurchase(res.rows[0]) : null;
      },

      insertRocketPurchase: async (input) => {
        const res = await client.query(
          `INSERT INTO rocket_purchases (
            user_id, rocket_id, rocket_name, price_usdt, currency,
            payment_method, network_id, tx_hash, status, idempotency_key, note, confirmed_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
          [
            input.userId,
            input.rocketId,
            input.rocketName,
            input.priceUsdt,
            input.currency,
            input.paymentMethod,
            input.networkId,
            input.txHash,
            input.status,
            input.idempotencyKey,
            input.note,
            input.confirmedAt,
          ],
        );
        return mapRocketPurchase(res.rows[0]);
      },

      updateRocketPurchase: async (id, patch) => {
        const curRes = await client.query('SELECT * FROM rocket_purchases WHERE id = $1 FOR UPDATE', [id]);
        if (!curRes.rows[0]) throw new Error(`Rocket purchase ${id} not found`);
        const cur = mapRocketPurchase(curRes.rows[0]);
        const merged = { ...cur, ...patch };
        const res = await client.query(
          `UPDATE rocket_purchases SET
            status = $2, tx_hash = $3, note = $4, confirmed_at = $5, updated_at = NOW()
           WHERE id = $1 RETURNING *`,
          [id, merged.status, merged.txHash, merged.note, merged.confirmedAt],
        );
        return mapRocketPurchase(res.rows[0]);
      },

      listRocketPurchases: async (userId) => {
        const res = await client.query(
          'SELECT * FROM rocket_purchases WHERE user_id = $1 ORDER BY created_at DESC',
          [userId],
        );
        return res.rows.map(mapRocketPurchase);
      },

      findDepositById: async (id, forUpdate) => {
        const res = await client.query(
          `SELECT * FROM deposits WHERE id = $1${lock(forUpdate)}`,
          [id],
        );
        return res.rows[0] ? mapDeposit(res.rows[0]) : null;
      },

      findDepositByTxHash: async (networkId, txHash) => {
        const res = await client.query(
          'SELECT * FROM deposits WHERE network_id = $1 AND LOWER(tx_hash) = LOWER($2)',
          [networkId, txHash],
        );
        return res.rows[0] ? mapDeposit(res.rows[0]) : null;
      },

      insertDeposit: async (input) => {
        const res = await client.query(
          `INSERT INTO deposits (
            user_id, purpose, network_id, token_contract, receiving_wallet,
            expected_amount_usdt, actual_amount_usdt, tx_hash, sender_address,
            confirmations, status, rejection_reason, verified_at, expires_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
          [
            input.userId,
            input.purpose,
            input.networkId,
            input.tokenContract,
            input.receivingWallet,
            input.expectedAmountUsdt,
            input.actualAmountUsdt,
            input.txHash,
            input.senderAddress,
            input.confirmations,
            input.status,
            input.rejectionReason,
            input.verifiedAt,
            input.expiresAt,
          ],
        );
        return mapDeposit(res.rows[0]);
      },

      updateDeposit: async (id, patch) => {
        const curRes = await client.query('SELECT * FROM deposits WHERE id = $1 FOR UPDATE', [id]);
        if (!curRes.rows[0]) throw new Error(`Deposit ${id} not found`);
        const cur = mapDeposit(curRes.rows[0]);
        const merged = { ...cur, ...patch };
        const res = await client.query(
          `UPDATE deposits SET
            actual_amount_usdt = $2, tx_hash = $3, sender_address = $4,
            confirmations = $5, status = $6, rejection_reason = $7,
            verified_at = $8, updated_at = NOW()
           WHERE id = $1 RETURNING *`,
          [
            id,
            merged.actualAmountUsdt,
            merged.txHash,
            merged.senderAddress,
            merged.confirmations,
            merged.status,
            merged.rejectionReason,
            merged.verifiedAt,
          ],
        );
        return mapDeposit(res.rows[0]);
      },

      listDeposits: async ({ userId, status, limit, offset }) => {
        const conditions: string[] = [];
        const params: unknown[] = [];
        if (userId) {
          params.push(userId);
          conditions.push(`user_id = $${params.length}`);
        }
        if (status) {
          params.push(status);
          conditions.push(`status = $${params.length}`);
        }
        const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
        const countRes = await client.query<{ cnt: string }>(
          `SELECT COUNT(*) AS cnt FROM deposits ${where}`,
          params,
        );
        const listRes = await client.query(
          `SELECT * FROM deposits ${where} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
          [...params, limit, offset],
        );
        return {
          total: Number(countRes.rows[0].cnt),
          items: listRes.rows.map(mapDeposit),
        };
      },

      getVerificationRecord: async (userId) => {
        const res = await client.query('SELECT * FROM verification_records WHERE user_id = $1', [userId]);
        const r = res.rows[0];
        if (!r) return null;
        return {
          id: String(r.id),
          userId: String(r.user_id),
          unlockedVia: r.unlocked_via as 'deposit' | 'referrals',
          depositId: r.deposit_id ? String(r.deposit_id) : null,
          verificationCreditAwarded: Boolean(r.verification_credit_awarded),
          creditAmountUsd: String(r.credit_amount_usd),
          unlockedAt: new Date(String(r.unlocked_at)),
        };
      },

      insertVerificationRecord: async (input) => {
        const res = await client.query(
          `INSERT INTO verification_records (
            user_id, unlocked_via, deposit_id, verification_credit_awarded, credit_amount_usd, unlocked_at
          ) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
          [
            input.userId,
            input.unlockedVia,
            input.depositId,
            input.verificationCreditAwarded,
            input.creditAmountUsd,
            input.unlockedAt,
          ],
        );
        const r = res.rows[0];
        return {
          id: String(r.id),
          userId: String(r.user_id),
          unlockedVia: r.unlocked_via as 'deposit' | 'referrals',
          depositId: r.deposit_id ? String(r.deposit_id) : null,
          verificationCreditAwarded: Boolean(r.verification_credit_awarded),
          creditAmountUsd: String(r.credit_amount_usd),
          unlockedAt: new Date(String(r.unlocked_at)),
        };
      },

      findWithdrawalById: async (id, forUpdate) => {
        const res = await client.query(
          `SELECT * FROM withdrawals WHERE id = $1${lock(forUpdate)}`,
          [id],
        );
        return res.rows[0] ? mapWithdrawal(res.rows[0]) : null;
      },

      findWithdrawalByIdempotency: async (userId, idempotencyKey) => {
        const res = await client.query(
          'SELECT * FROM withdrawals WHERE user_id = $1 AND idempotency_key = $2',
          [userId, idempotencyKey],
        );
        return res.rows[0] ? mapWithdrawal(res.rows[0]) : null;
      },

      insertWithdrawal: async (input) => {
        const res = await client.query(
          `INSERT INTO withdrawals (
            user_id, amount_usdt, fee_usdt, net_amount_usdt, network, destination_address,
            status, idempotency_key, tx_reference, note, reviewed_by_admin_id, reviewed_at, completed_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
          [
            input.userId,
            input.amountUsdt,
            input.feeUsdt,
            input.netAmountUsdt,
            input.network,
            input.destinationAddress,
            input.status,
            input.idempotencyKey,
            input.txReference,
            input.note,
            input.reviewedByAdminId,
            input.reviewedAt,
            input.completedAt,
          ],
        );
        return mapWithdrawal(res.rows[0]);
      },

      updateWithdrawal: async (id, patch) => {
        const curRes = await client.query('SELECT * FROM withdrawals WHERE id = $1 FOR UPDATE', [id]);
        if (!curRes.rows[0]) throw new Error(`Withdrawal ${id} not found`);
        const cur = mapWithdrawal(curRes.rows[0]);
        const merged = { ...cur, ...patch };
        const res = await client.query(
          `UPDATE withdrawals SET
            status = $2, tx_reference = $3, note = $4,
            reviewed_by_admin_id = $5, reviewed_at = $6, completed_at = $7, updated_at = NOW()
           WHERE id = $1 RETURNING *`,
          [
            id,
            merged.status,
            merged.txReference,
            merged.note,
            merged.reviewedByAdminId,
            merged.reviewedAt,
            merged.completedAt,
          ],
        );
        return mapWithdrawal(res.rows[0]);
      },

      listWithdrawals: async ({ userId, status, limit, offset }) => {
        const conditions: string[] = [];
        const params: unknown[] = [];
        if (userId) {
          params.push(userId);
          conditions.push(`user_id = $${params.length}`);
        }
        if (status) {
          params.push(status);
          conditions.push(`status = $${params.length}`);
        }
        const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
        const countRes = await client.query<{ cnt: string }>(
          `SELECT COUNT(*) AS cnt FROM withdrawals ${where}`,
          params,
        );
        const listRes = await client.query(
          `SELECT * FROM withdrawals ${where} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
          [...params, limit, offset],
        );
        return {
          total: Number(countRes.rows[0].cnt),
          items: listRes.rows.map(mapWithdrawal),
        };
      },

      findReferralByReferredUser: async (referredUserId) => {
        const res = await client.query('SELECT * FROM referrals WHERE referred_user_id = $1', [
          referredUserId,
        ]);
        return res.rows[0] ? mapReferral(res.rows[0]) : null;
      },

      findReferralByReferredTelegramId: async (telegramId) => {
        const res = await client.query('SELECT * FROM referrals WHERE referred_telegram_id = $1', [
          telegramId,
        ]);
        return res.rows[0] ? mapReferral(res.rows[0]) : null;
      },

      insertReferral: async (input) => {
        const res = await client.query(
          `INSERT INTO referrals (
            referrer_user_id, referred_user_id, referred_telegram_id,
            referral_code_used, status, rejection_reason, verified_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
          [
            input.referrerUserId,
            input.referredUserId,
            input.referredTelegramId,
            input.referralCodeUsed,
            input.status,
            input.rejectionReason,
            input.verifiedAt,
          ],
        );
        return mapReferral(res.rows[0]);
      },

      updateReferral: async (id, patch) => {
        const curRes = await client.query('SELECT * FROM referrals WHERE id = $1 FOR UPDATE', [id]);
        if (!curRes.rows[0]) throw new Error(`Referral ${id} not found`);
        const cur = mapReferral(curRes.rows[0]);
        const merged = { ...cur, ...patch };
        const res = await client.query(
          `UPDATE referrals SET status = $2, rejection_reason = $3, verified_at = $4 WHERE id = $1 RETURNING *`,
          [id, merged.status, merged.rejectionReason, merged.verifiedAt],
        );
        return mapReferral(res.rows[0]);
      },

      listReferralsByReferrer: async (referrerUserId) => {
        const res = await client.query(
          'SELECT * FROM referrals WHERE referrer_user_id = $1 ORDER BY created_at DESC',
          [referrerUserId],
        );
        return res.rows.map(mapReferral);
      },

      insertReferralEvent: async (referralId, eventType, metadata = {}) => {
        await client.query(
          'INSERT INTO referral_events (referral_id, event_type, metadata) VALUES ($1,$2,$3)',
          [referralId, eventType, JSON.stringify(metadata)],
        );
      },

      getIdempotencyKey: async (scope, key) => {
        const res = await client.query(
          'SELECT * FROM idempotency_keys WHERE scope = $1 AND key = $2',
          [scope, key],
        );
        const r = res.rows[0];
        if (!r) return null;
        return {
          scope: String(r.scope),
          key: String(r.key),
          requestHash: String(r.request_hash),
          responseStatus: r.response_status !== null ? Number(r.response_status) : null,
          responseBody: r.response_body,
          createdAt: new Date(String(r.created_at)),
        };
      },

      saveIdempotencyKey: async (record: Omit<IdempotencyRecord, 'createdAt'>) => {
        await client.query(
          `INSERT INTO idempotency_keys (scope, key, request_hash, response_status, response_body)
           VALUES ($1,$2,$3,$4,$5)
           ON CONFLICT (scope, key) DO UPDATE SET
             response_status = EXCLUDED.response_status,
             response_body = EXCLUDED.response_body`,
          [
            record.scope,
            record.key,
            record.requestHash,
            record.responseStatus,
            JSON.stringify(record.responseBody),
          ],
        );
      },

      findAdminById: async (id) => {
        const res = await client.query('SELECT * FROM admin_users WHERE id = $1', [id]);
        return res.rows[0] ? mapAdmin(res.rows[0]) : null;
      },

      findAdminByEmail: async (email) => {
        const res = await client.query('SELECT * FROM admin_users WHERE LOWER(email) = LOWER($1)', [
          email.trim(),
        ]);
        return res.rows[0] ? mapAdmin(res.rows[0]) : null;
      },

      countAdmins: async () => {
        const res = await client.query<{ cnt: string }>('SELECT COUNT(*) AS cnt FROM admin_users');
        return Number(res.rows[0].cnt);
      },

      createAdminUser: async (input) => {
        const res = await client.query(
          `INSERT INTO admin_users (email, password_hash, role, totp_secret, totp_enabled, is_active, last_login_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
          [
            input.email.trim().toLowerCase(),
            input.passwordHash,
            input.role,
            input.totpSecret,
            input.totpEnabled,
            input.isActive,
            input.lastLoginAt,
          ],
        );
        return mapAdmin(res.rows[0]);
      },

      updateAdminUser: async (id, patch) => {
        const curRes = await client.query('SELECT * FROM admin_users WHERE id = $1 FOR UPDATE', [id]);
        if (!curRes.rows[0]) throw new Error(`Admin ${id} not found`);
        const cur = mapAdmin(curRes.rows[0]);
        const merged = { ...cur, ...patch };
        const res = await client.query(
          `UPDATE admin_users SET
            password_hash = $2, role = $3, totp_secret = $4, totp_enabled = $5,
            is_active = $6, last_login_at = $7, updated_at = NOW()
           WHERE id = $1 RETURNING *`,
          [
            id,
            merged.passwordHash,
            merged.role,
            merged.totpSecret,
            merged.totpEnabled,
            merged.isActive,
            merged.lastLoginAt,
          ],
        );
        return mapAdmin(res.rows[0]);
      },

      createAdminSession: async (input) => {
        const res = await client.query(
          `INSERT INTO admin_sessions (admin_id, token_hash, expires_at, revoked_at, ip_address)
           VALUES ($1,$2,$3,$4,$5) RETURNING *`,
          [input.adminId, input.tokenHash, input.expiresAt, input.revokedAt, input.ipAddress],
        );
        const r = res.rows[0];
        return {
          id: String(r.id),
          adminId: String(r.admin_id),
          tokenHash: String(r.token_hash),
          expiresAt: new Date(String(r.expires_at)),
          revokedAt: r.revoked_at ? new Date(String(r.revoked_at)) : null,
          ipAddress: r.ip_address ? String(r.ip_address) : null,
          createdAt: new Date(String(r.created_at)),
        };
      },

      findAdminSessionByTokenHash: async (tokenHash) => {
        const res = await client.query('SELECT * FROM admin_sessions WHERE token_hash = $1', [tokenHash]);
        const r = res.rows[0];
        if (!r) return null;
        return {
          id: String(r.id),
          adminId: String(r.admin_id),
          tokenHash: String(r.token_hash),
          expiresAt: new Date(String(r.expires_at)),
          revokedAt: r.revoked_at ? new Date(String(r.revoked_at)) : null,
          ipAddress: r.ip_address ? String(r.ip_address) : null,
          createdAt: new Date(String(r.created_at)),
        };
      },

      revokeAdminSession: async (tokenHash) => {
        await client.query(
          'UPDATE admin_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL',
          [tokenHash],
        );
      },

      insertAdminAuditLog: async (input) => {
        const res = await client.query(
          `INSERT INTO admin_audit_logs (admin_id, admin_email, admin_role, action, target_type, target_id, reason, metadata)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
          [
            input.adminId,
            input.adminEmail,
            input.adminRole,
            input.action,
            input.targetType,
            input.targetId,
            input.reason,
            JSON.stringify(input.metadata ?? {}),
          ],
        );
        const r = res.rows[0];
        return {
          id: String(r.id),
          adminId: String(r.admin_id),
          adminEmail: String(r.admin_email),
          adminRole: r.admin_role as AdminAuditLogRecord['adminRole'],
          action: String(r.action),
          targetType: String(r.target_type),
          targetId: String(r.target_id),
          reason: String(r.reason),
          metadata: (r.metadata as Record<string, unknown>) ?? {},
          createdAt: new Date(String(r.created_at)),
        };
      },

      listAdminAuditLogs: async (limit, offset) => {
        const countRes = await client.query<{ cnt: string }>('SELECT COUNT(*) AS cnt FROM admin_audit_logs');
        const listRes = await client.query(
          'SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT $1 OFFSET $2',
          [limit, offset],
        );
        return {
          total: Number(countRes.rows[0].cnt),
          items: listRes.rows.map((r) => ({
            id: String(r.id),
            adminId: String(r.admin_id),
            adminEmail: String(r.admin_email),
            adminRole: r.admin_role as AdminAuditLogRecord['adminRole'],
            action: String(r.action),
            targetType: String(r.target_type),
            targetId: String(r.target_id),
            reason: String(r.reason),
            metadata: (r.metadata as Record<string, unknown>) ?? {},
            createdAt: new Date(String(r.created_at)),
          })),
        };
      },

      insertSystemEvent: async (input) => {
        const res = await client.query(
          `INSERT INTO system_events (event_type, severity, message, metadata)
           VALUES ($1,$2,$3,$4) RETURNING *`,
          [input.eventType, input.severity, input.message, JSON.stringify(input.metadata ?? {})],
        );
        const r = res.rows[0];
        return {
          id: String(r.id),
          eventType: String(r.event_type),
          severity: r.severity as SystemEventRecord['severity'],
          message: String(r.message),
          metadata: (r.metadata as Record<string, unknown>) ?? {},
          createdAt: new Date(String(r.created_at)),
        };
      },

      getDashboardMetrics: async (now) => {
        const dayAgo = new Date(now.getTime() - 86_400_000);
        const userAgg = await client.query<{
          total: string;
          active: string;
          blocked: string;
          dau: string;
        }>(
          `SELECT
             COUNT(*) AS total,
             COUNT(*) FILTER (WHERE account_status = 'ACTIVE') AS active,
             COUNT(*) FILTER (WHERE account_status = 'BLOCKED') AS blocked,
             COUNT(*) FILTER (WHERE last_login_at >= $1) AS dau
           FROM users`,
          [dayAgo],
        );
        const tokenAgg = await client.query<{
          mined: string;
          sold: string;
          outstanding: string;
        }>(
          `SELECT
             COALESCE(SUM(total_mined_musk), 0) AS mined,
             COALESCE(SUM(sold_musk), 0) AS sold,
             COALESCE(SUM(available_musk + pending_musk), 0) AS outstanding
           FROM token_accounts`,
        );
        const usdAgg = await client.query<{ credited: string }>(
          'SELECT COALESCE(SUM(total_earned_usd + total_deposited_usd), 0) AS credited FROM usd_accounts',
        );
        const depAgg = await client.query<{ total: string; verified: string }>(
          `SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE status = 'CONFIRMED') AS verified FROM deposits`,
        );
        const wdAgg = await client.query<{ total: string; pending: string }>(
          `SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE status IN ('PENDING','UNDER_REVIEW','APPROVED','PROCESSING')) AS pending FROM withdrawals`,
        );
        const rocketPurchaseAgg = await client.query<{ total: string }>(
          "SELECT COUNT(*) AS total FROM rocket_purchases WHERE status = 'Confirmed'",
        );
        const distRes = await client.query<{ active_rocket_id: string; cnt: string }>(
          'SELECT active_rocket_id, COUNT(*) AS cnt FROM mining_sessions GROUP BY active_rocket_id',
        );
        const refAgg = await client.query<{ total: string }>('SELECT COUNT(*) AS total FROM referrals');
        const econRes = await client.query<{ musk_per_usd: string }>(
          'SELECT musk_per_usd FROM economy_settings WHERE is_current = TRUE ORDER BY version DESC LIMIT 1',
        );

        const muskPerUsd = econRes.rows[0]?.musk_per_usd ?? '10000';
        const outstandingUsd = D(tokenAgg.rows[0].outstanding).div(muskPerUsd).toDecimalPlaces(6);
        const activeRocketDistribution: Record<string, number> = {};
        for (const r of distRes.rows) {
          activeRocketDistribution[r.active_rocket_id] = Number(r.cnt);
        }

        return {
          totalUsers: Number(userAgg.rows[0].total),
          activeUsers: Number(userAgg.rows[0].active),
          blockedUsers: Number(userAgg.rows[0].blocked),
          dailyActiveUsers: Number(userAgg.rows[0].dau),
          totalMuskMined: String(tokenAgg.rows[0].mined),
          totalMuskSold: String(tokenAgg.rows[0].sold),
          totalUsdCredited: String(usdAgg.rows[0].credited),
          totalDeposits: Number(depAgg.rows[0].total),
          totalVerifiedDeposits: Number(depAgg.rows[0].verified),
          totalWithdrawals: Number(wdAgg.rows[0].total),
          pendingWithdrawals: Number(wdAgg.rows[0].pending),
          totalRocketPurchases: Number(rocketPurchaseAgg.rows[0].total),
          activeRocketDistribution,
          totalReferralCount: Number(refAgg.rows[0].total),
          outstandingTokenLiabilityUsd: outstandingUsd.toString(),
        };
      },
    };
  }
}
