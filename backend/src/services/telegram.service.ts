import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Repository, TxContext } from '../database/repository.js';
import { UserRecord } from '../types/domain.js';
import {
  generateReferralCode,
  sha256Hex,
  VerifiedTelegramUser,
  verifyTelegramInitData,
} from '../utils/crypto.js';
import { UnauthorizedError } from '../utils/errors.js';

export interface AuthSessionResult {
  token: string;
  expiresAt: Date;
  user: UserRecord;
  isNewUser: boolean;
}

export interface UserJwtPayload {
  sub: string;
  tgId: number;
  type: 'user';
  jti: string;
}

function parseJwtExpiryMs(spec: string): number {
  const m = /^(\d+)([smhd])$/.exec(spec.trim());
  if (!m) return 7 * 24 * 3600 * 1000;
  const val = Number(m[1]);
  const unit = m[2];
  if (unit === 's') return val * 1000;
  if (unit === 'm') return val * 60 * 1000;
  if (unit === 'h') return val * 3600 * 1000;
  return val * 24 * 3600 * 1000;
}

async function resolveReferrerInTx(
  tx: TxContext,
  startParam: string | undefined,
  selfTelegramId: number,
): Promise<UserRecord | null> {
  if (!startParam) return null;
  const trimmed = startParam.trim();
  if (!trimmed) return null;

  let candidate: UserRecord | null = null;
  if (/^ref_\d+$/i.test(trimmed)) {
    const refTgId = Number(trimmed.slice(4));
    if (Number.isInteger(refTgId) && refTgId > 0 && refTgId !== selfTelegramId) {
      candidate = await tx.findUserByTelegramId(refTgId);
    }
  } else {
    candidate = await tx.findUserByReferralCode(trimmed);
  }

  if (!candidate || candidate.telegramId === selfTelegramId) {
    return null;
  }
  return candidate;
}

export async function findOrCreateTelegramUserInTx(
  tx: TxContext,
  tgUser: VerifiedTelegramUser,
  startParam?: string,
): Promise<{ user: UserRecord; isNewUser: boolean }> {
  const now = await tx.now();
  const existing = await tx.findUserByTelegramId(tgUser.id, true);
  if (existing) {
    const updated = await tx.updateUser(existing.id, {
      username: tgUser.username ?? existing.username,
      firstName: tgUser.first_name || existing.firstName,
      lastName: tgUser.last_name ?? existing.lastName,
      photoUrl: tgUser.photo_url ?? existing.photoUrl,
      lastLoginAt: now,
    });
    return { user: updated, isNewUser: false };
  }

  const economy = await tx.getCurrentEconomy(false);
  const starterRocket = await tx.getRocketById('falcon-starter');
  if (!starterRocket) {
    throw new Error('Starter rocket falcon-starter is missing from database');
  }

  const referrer = await resolveReferrerInTx(tx, startParam, tgUser.id);
  const referralCode = generateReferralCode(tgUser.id);

  const created = await tx.createUser({
    telegramId: tgUser.id,
    username: tgUser.username ?? null,
    firstName: tgUser.first_name,
    lastName: tgUser.last_name ?? null,
    photoUrl: tgUser.photo_url ?? null,
    level: 1,
    accountStatus: 'ACTIVE',
    blockedReason: null,
    referralCode,
    referredByUserId: referrer ? referrer.id : null,
    withdrawalUnlocked: false,
    withdrawalUnlockedVia: null,
    withdrawalUnlockedAt: null,
    lastLoginAt: now,
  });

  await tx.upsertUserRocket({
    userId: created.id,
    rocketId: starterRocket.id,
    isActive: true,
    acquiredVia: 'STARTER',
    purchaseId: null,
    activatedAt: now,
  });

  await tx.upsertMiningSession({
    userId: created.id,
    activeRocketId: starterRocket.id,
    miningStatus: 'ACTIVE',
    currentMiningRatePerMin: starterRocket.miningSpeedPerMin,
    currentPowerKw: starterRocket.powerKw,
    baseEnergyConsumedWh: '0',
    miningStartedAt: now,
    lastMiningSettlementAt: now,
    updatedAt: now,
  });

  await tx.upsertEnergyAccount({
    userId: created.id,
    energyAvailableKwh: economy.maxEnergyKwh,
    energyCapacityKwh: economy.maxEnergyKwh,
    regenerationPerHourKwh: economy.energyRegenerationKwhPerHour,
    consumptionPerHourKwh: starterRocket.energyConsumptionPerHourKwh,
    lastSettledAt: now,
    updatedAt: now,
  });

  await tx.upsertTokenAccount({
    userId: created.id,
    totalMinedMusk: '0',
    availableMusk: '0',
    soldMusk: '0',
    pendingMusk: '0',
    updatedAt: now,
  });

  await tx.upsertUsdAccount({
    userId: created.id,
    walletBalanceUsd: '0',
    withdrawableBalanceUsd: '0',
    reservedWithdrawalUsd: '0',
    totalEarnedUsd: '0',
    totalDepositedUsd: '0',
    totalWithdrawnUsd: '0',
    updatedAt: now,
  });

  if (referrer) {
    const existingRefByTg = await tx.findReferralByReferredTelegramId(tgUser.id);
    if (!existingRefByTg) {
      const refRecord = await tx.insertReferral({
        referrerUserId: referrer.id,
        referredUserId: created.id,
        referredTelegramId: tgUser.id,
        referralCodeUsed: startParam ?? referrer.referralCode,
        status: 'PENDING',
        rejectionReason: null,
        verifiedAt: null,
      });
      await tx.insertReferralEvent(refRecord.id, 'SIGNUP_RECORDED', {
        referrerUserId: referrer.id,
        referredUserId: created.id,
      });
    }
  }

  return { user: created, isNewUser: true };
}

export async function authenticateWithTelegramInitData(
  repo: Repository,
  rawInitData: string,
  meta?: { ipAddress?: string; userAgent?: string; botTokenOverride?: string },
): Promise<AuthSessionResult> {
  let verified;
  try {
    verified = verifyTelegramInitData(
      rawInitData,
      meta?.botTokenOverride ?? env.BOT_TOKEN,
      env.TELEGRAM_INIT_DATA_MAX_AGE_SECONDS,
    );
  } catch (err) {
    throw new UnauthorizedError(
      err instanceof Error ? err.message : 'Invalid Telegram authentication',
      'INVALID_TELEGRAM_AUTH',
    );
  }

  return repo.withTransaction(async (tx) => {
    const { user, isNewUser } = await findOrCreateTelegramUserInTx(
      tx,
      verified.user,
      verified.startParam,
    );

    const now = await tx.now();
    const ttlMs = parseJwtExpiryMs(env.JWT_EXPIRES_IN);
    const expiresAt = new Date(now.getTime() + ttlMs);
    const jti = sha256Hex(`${user.id}:${now.getTime()}:${Math.random()}`);

    const payload: UserJwtPayload = {
      sub: user.id,
      tgId: user.telegramId,
      type: 'user',
      jti,
    };

    const token = jwt.sign(payload, env.JWT_SECRET, {
      expiresIn: Math.floor(ttlMs / 1000),
    });

    await tx.createUserSession({
      userId: user.id,
      tokenHash: sha256Hex(token),
      expiresAt,
      revokedAt: null,
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    return {
      token,
      expiresAt,
      user,
      isNewUser,
    };
  });
}

export async function revokeUserSessionToken(repo: Repository, token: string): Promise<void> {
  await repo.withTransaction(async (tx) => {
    await tx.revokeUserSession(sha256Hex(token));
  });
}
