import { Decimal } from 'decimal.js';
import { formatVirtualPowerDisplay } from '../config/economy.js';
import { RocketDefinition } from '../config/rockets.js';
import { TxContext } from '../database/repository.js';
import { EnergyAccountRecord, MiningSessionRecord, MiningStatus, TokenAccountRecord, UserRecord } from '../types/domain.js';
import { D, toNumericNumber } from '../utils/decimal.js';
import { BadRequestError, ForbiddenError } from '../utils/errors.js';
import { settleEnergyInTx } from './energy.service.js';

export interface SettledUserState {
  user: UserRecord;
  session: MiningSessionRecord;
  energy: EnergyAccountRecord;
  tokens: TokenAccountRecord;
  activeRocket: RocketDefinition;
  emissionRestrictedReason: string | null;
}

/**
 * Atomically settles elapsed energy & MUSK rewards inside an existing DB transaction.
 * Enforces:
 * - Account status (BLOCKED/SUSPENDED accounts accrue 0 rewards)
 * - Global & per-user daily emission limits and max outstanding liability cap
 * - Exact decimal arithmetic with append-only financial_ledger entries
 */
export async function settleMiningInTx(
  tx: TxContext,
  userId: string,
  reason = 'request_sync',
  customNow?: Date,
): Promise<SettledUserState> {
  const now = customNow ?? (await tx.now());
  const user = await tx.findUserById(userId, true);
  if (!user) {
    throw new Error(`User ${userId} not found`);
  }

  const economy = await tx.getCurrentEconomy(false);
  const session = await tx.getMiningSession(userId, true);
  const tokens = await tx.getTokenAccount(userId, true);
  if (!session || !tokens) {
    throw new Error(`Mining or token account missing for user ${userId}`);
  }

  const activeRocket = await tx.getRocketById(session.activeRocketId);
  if (!activeRocket) {
    throw new Error(`Active rocket ${session.activeRocketId} missing`);
  }

  const effectiveStatus: MiningStatus =
    user.accountStatus !== 'ACTIVE' ? 'BLOCKED' : session.miningStatus;

  const energyResult = await settleEnergyInTx(tx, userId, effectiveStatus, economy, now);

  let muskCredited = D(0);
  let emissionRestrictedReason: string | null = null;

  if (
    effectiveStatus === 'ACTIVE' &&
    !economy.globalMiningPaused &&
    energyResult.activeSeconds.gt(0)
  ) {
    const elapsedMinutes = energyResult.activeSeconds.div(60);
    let candidateMusk = D(session.currentMiningRatePerMin).mul(elapsedMinutes);

    // Check per-user daily limit, global daily emission limit, and outstanding liability cap
    const [todayGlobal, todayUser, totalOutstanding] = await Promise.all([
      tx.getTodayGlobalMinedMusk(now),
      tx.getTodayUserMinedMusk(userId, now),
      tx.getTotalOutstandingMusk(),
    ]);

    const userDailyRemaining = Decimal.max(
      0,
      D(economy.perUserDailyMiningLimit).minus(todayUser),
    );
    const globalDailyRemaining = Decimal.max(
      0,
      D(economy.dailyTokenIssuanceLimit).minus(todayGlobal),
    );
    const maxLiabilityMusk = D(economy.maxOutstandingLiabilityUsd).mul(economy.muskPerUsd);
    const liabilityRemaining = Decimal.max(0, maxLiabilityMusk.minus(totalOutstanding));

    const cap = Decimal.min(userDailyRemaining, globalDailyRemaining, liabilityRemaining);
    if (cap.lt(candidateMusk)) {
      candidateMusk = cap;
      if (userDailyRemaining.lte(0)) {
        emissionRestrictedReason = 'Per-user daily mining emission limit reached';
      } else if (globalDailyRemaining.lte(0)) {
        emissionRestrictedReason = 'Global daily token issuance limit reached';
      } else {
        emissionRestrictedReason = 'Maximum outstanding token redemption liability reached';
      }
      await tx.insertSystemEvent({
        eventType: 'EMISSION_LIMIT_REACHED',
        severity: 'WARN',
        message: emissionRestrictedReason,
        metadata: { userId, cap: cap.toString() },
      });
    }

    muskCredited = candidateMusk.toDecimalPlaces(8, Decimal.ROUND_DOWN);
  } else if (economy.globalMiningPaused) {
    emissionRestrictedReason = 'Global mining is temporarily paused by administrator';
  }

  let updatedTokens = tokens;
  if (muskCredited.gt(0)) {
    const prevAvailable = D(tokens.availableMusk);
    const nextAvailable = prevAvailable.plus(muskCredited);
    const nextTotalMined = D(tokens.totalMinedMusk).plus(muskCredited);

    updatedTokens = await tx.upsertTokenAccount({
      ...tokens,
      totalMinedMusk: nextTotalMined.toDecimalPlaces(8).toString(),
      availableMusk: nextAvailable.toDecimalPlaces(8).toString(),
      updatedAt: now,
    });

    const settlement = await tx.insertMiningSettlement({
      userId,
      rocketId: activeRocket.id,
      periodStart: session.lastMiningSettlementAt,
      periodEnd: now,
      activeSeconds: energyResult.activeSeconds.toDecimalPlaces(6).toString(),
      miningRatePerMin: session.currentMiningRatePerMin,
      muskCredited: muskCredited.toString(),
      energyConsumedKwh: energyResult.energyConsumedKwh.toDecimalPlaces(6).toString(),
      energyRegeneratedKwh: energyResult.energyRegeneratedKwh.toDecimalPlaces(6).toString(),
      reason,
    });

    await tx.appendLedger({
      userId,
      transactionType: 'MINING_REWARD',
      asset: 'MUSK',
      amount: muskCredited.toString(),
      direction: 'CREDIT',
      balanceBefore: prevAvailable.toString(),
      balanceAfter: nextAvailable.toString(),
      relatedOrderId: settlement.id,
      idempotencyKey: null,
      metadata: {
        rocketId: activeRocket.id,
        activeSeconds: energyResult.activeSeconds.toString(),
        reason,
      },
    });
  }

  const nextStatus: MiningStatus =
    user.accountStatus !== 'ACTIVE'
      ? 'BLOCKED'
      : economy.globalMiningPaused
        ? 'PAUSED'
        : energyResult.nextMiningStatus;

  const consumedWhDelta = energyResult.energyConsumedKwh.mul(1000);
  const nextConsumedWh = D(session.baseEnergyConsumedWh).plus(consumedWhDelta);

  const updatedSession = await tx.upsertMiningSession({
    ...session,
    miningStatus: nextStatus,
    baseEnergyConsumedWh: nextConsumedWh.toDecimalPlaces(6).toString(),
    lastMiningSettlementAt: now,
    updatedAt: now,
  });

  return {
    user,
    session: updatedSession,
    energy: energyResult.updatedEnergy,
    tokens: updatedTokens,
    activeRocket,
    emissionRestrictedReason,
  };
}

export async function toggleUserMiningInTx(
  tx: TxContext,
  userId: string,
): Promise<SettledUserState> {
  const settled = await settleMiningInTx(tx, userId, 'toggle_mining');

  if (settled.user.accountStatus !== 'ACTIVE') {
    throw new ForbiddenError('Account is restricted and cannot mine.', 'ACCOUNT_BLOCKED');
  }

  const economy = await tx.getCurrentEconomy(false);
  if (economy.globalMiningPaused) {
    throw new BadRequestError('Mining is currently paused globally.', 'MINING_PAUSED');
  }

  const wantsActive = settled.session.miningStatus !== 'ACTIVE';
  if (wantsActive && D(settled.energy.energyAvailableKwh).lte(0)) {
    throw new BadRequestError(
      'Energy reserve is exhausted. Wait for regeneration before resuming mining.',
      'ENERGY_EXHAUSTED',
    );
  }

  const now = await tx.now();
  const nextStatus: MiningStatus = wantsActive ? 'ACTIVE' : 'PAUSED';
  const updatedSession = await tx.upsertMiningSession({
    ...settled.session,
    miningStatus: nextStatus,
    miningStartedAt: wantsActive ? now : settled.session.miningStartedAt,
    lastMiningSettlementAt: now,
    updatedAt: now,
  });

  return {
    ...settled,
    session: updatedSession,
  };
}

export function buildMiningStatusV1Dto(settled: SettledUserState) {
  const power = formatVirtualPowerDisplay(settled.session.currentPowerKw);
  const ratePerMin = D(settled.session.currentMiningRatePerMin);
  const ratePerHour = ratePerMin.mul(60);
  const energyAvailable = D(settled.energy.energyAvailableKwh);
  const consumePerHour = D(settled.energy.consumptionPerHourKwh);
  const regenPerHour = D(settled.energy.regenerationPerHourKwh);
  const netDrain = consumePerHour.minus(regenPerHour);

  const estimatedHoursRemaining =
    netDrain.gt(0) && energyAvailable.gt(0)
      ? energyAvailable.div(netDrain).toDecimalPlaces(2).toString()
      : null;

  return {
    totalMusk: settled.tokens.totalMinedMusk,
    availableMusk: settled.tokens.availableMusk,
    soldMusk: settled.tokens.soldMusk,
    miningRatePerMinute: ratePerMin.toString(),
    miningRatePerHour: ratePerHour.toString(),
    powerKW: settled.session.currentPowerKw,
    powerDisplay: power.display,
    energyAvailableKwh: settled.energy.energyAvailableKwh,
    energyCapacityKwh: settled.energy.energyCapacityKwh,
    energyConsumptionPerHour: settled.energy.consumptionPerHourKwh,
    energyRegenerationPerHour: settled.energy.regenerationPerHourKwh,
    estimatedMiningTimeRemaining: estimatedHoursRemaining
      ? `${estimatedHoursRemaining} hours`
      : 'Unlimited',
    activeRocket: settled.activeRocket,
    miningStatus: settled.session.miningStatus,
    emissionRestrictedReason: settled.emissionRestrictedReason,
    lastSyncedAtMs: settled.session.lastMiningSettlementAt.getTime(),
  };
}

/** Compatibility shape matching existing frontend `MiningState` & `EnergyState` in `src/types/index.ts`. */
export function buildFrontendMiningAndEnergyDtos(settled: SettledUserState, economyBaseRate = '30', economyBasePower = '1000000') {
  const ratePerMin = D(settled.session.currentMiningRatePerMin);
  const ratePerHour = ratePerMin.mul(60);
  const miningStatus: 'ACTIVE' | 'INACTIVE' =
    settled.session.miningStatus === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE';

  return {
    mining: {
      baseMinedMusk: toNumericNumber(settled.tokens.totalMinedMusk, 4),
      availableBalanceMusk: toNumericNumber(settled.tokens.availableMusk, 4),
      baseEnergyConsumedWh: toNumericNumber(settled.session.baseEnergyConsumedWh, 2),
      lastSyncedAtMs: settled.session.lastMiningSettlementAt.getTime(),
      baseMiningRatePerMinute: Number(economyBaseRate),
      basePowerKw: Number(economyBasePower),
      multiplier: Number(settled.activeRocket.multiplier),
      powerOutputKw: Number(settled.session.currentPowerKw),
      miningRatePerMinute: Number(ratePerMin.toString()),
      miningRatePerHour: Number(ratePerHour.toString()),
      activeRocketId: settled.activeRocket.id,
      ownedRocketIds: [] as string[], // populated by caller from user_rockets
      status: miningStatus,
    },
    energy: {
      current: toNumericNumber(settled.energy.energyAvailableKwh, 4),
      max: toNumericNumber(settled.energy.energyCapacityKwh, 2),
      recoveryPerHour: toNumericNumber(settled.energy.regenerationPerHourKwh, 4),
      recoveryPerMinute: toNumericNumber(D(settled.energy.regenerationPerHourKwh).div(60), 6),
      consumptionPerHour: toNumericNumber(settled.energy.consumptionPerHourKwh, 4),
      lastUpdatedAtMs: settled.energy.lastSettledAt.getTime(),
    },
  };
}
