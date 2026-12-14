import { env } from '../config/env.js';
import { Repository } from '../database/repository.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';

export class ReferralService {
  constructor(private readonly repo: Repository) {}

  public async getStats(userId: string) {
    return this.repo.read(async (tx) => {
      const [user, referrals, economy] = await Promise.all([
        tx.findUserById(userId),
        tx.listReferralsByReferrer(userId),
        tx.getCurrentEconomy(),
      ]);
      if (!user) throw new NotFoundError('User not found');

      const verifiedCount = referrals.filter((r) => r.status === 'VERIFIED').length;
      const pendingCount = referrals.filter((r) => r.status === 'PENDING').length;

      return {
        verifiedCount,
        pendingCount,
        totalCount: referrals.length,
        requiredCount: economy.requiredVerifiedReferrals,
        referralCode: user.referralCode,
        referralLink: `https://t.me/${env.BOT_USERNAME}?startapp=ref_${user.telegramId}`,
        withdrawalUnlocked: user.withdrawalUnlocked,
      };
    });
  }

  public async listReferrals(userId: string) {
    return this.repo.read((tx) => tx.listReferralsByReferrer(userId));
  }

  /**
   * Evaluates and marks eligible referrals as VERIFIED.
   * Requires unique Telegram accounts, active status, no self-referral, and real user activity.
   * Unlocks withdrawals automatically once verifiedCount >= economy.requiredVerifiedReferrals (20).
   */
  public async verifyReferralsForUser(referrerUserId: string) {
    return this.repo.withTransaction(async (tx) => {
      const referrer = await tx.findUserById(referrerUserId, true);
      if (!referrer) throw new NotFoundError('User not found');
      if (referrer.accountStatus !== 'ACTIVE') {
        throw new ForbiddenError('Blocked accounts cannot generate referral rewards', 'ACCOUNT_BLOCKED');
      }

      const economy = await tx.getCurrentEconomy(false);
      const referrals = await tx.listReferralsByReferrer(referrer.id);
      const seenTelegramIds = new Set<number>();
      const now = await tx.now();

      for (const ref of referrals) {
        if (ref.referredUserId === referrer.id || ref.referredTelegramId === referrer.telegramId) {
          if (ref.status !== 'FRAUD_FLAGGED') {
            await tx.updateReferral(ref.id, {
              status: 'FRAUD_FLAGGED',
              rejectionReason: 'Self-referral attempt',
            });
          }
          continue;
        }

        if (seenTelegramIds.has(ref.referredTelegramId)) {
          if (ref.status !== 'FRAUD_FLAGGED') {
            await tx.updateReferral(ref.id, {
              status: 'FRAUD_FLAGGED',
              rejectionReason: 'Duplicate Telegram identity',
            });
          }
          continue;
        }
        seenTelegramIds.add(ref.referredTelegramId);

        if (ref.status !== 'PENDING') continue;

        const referredUser = await tx.findUserById(ref.referredUserId);
        if (!referredUser || referredUser.accountStatus !== 'ACTIVE') {
          await tx.updateReferral(ref.id, {
            status: 'REJECTED',
            rejectionReason: 'Referred account is inactive or blocked',
          });
          await tx.insertReferralEvent(ref.id, 'VERIFICATION_REJECTED', {
            reason: 'account_inactive_or_blocked',
          });
          continue;
        }

        const referredTokens = await tx.getTokenAccount(referredUser.id);
        const referredSession = await tx.getMiningSession(referredUser.id);
        const hasActivity = Boolean(referredSession && referredTokens);

        if (hasActivity) {
          await tx.updateReferral(ref.id, {
            status: 'VERIFIED',
            verifiedAt: now,
          });
          await tx.insertReferralEvent(ref.id, 'REFERRAL_VERIFIED', {
            referredUserId: referredUser.id,
          });
        }
      }

      const refreshed = await tx.listReferralsByReferrer(referrer.id);
      const verifiedCount = refreshed.filter((r) => r.status === 'VERIFIED').length;

      let unlockedNow = false;
      if (verifiedCount >= economy.requiredVerifiedReferrals && !referrer.withdrawalUnlocked) {
        const existingVerif = await tx.getVerificationRecord(referrer.id);
        if (!existingVerif) {
          await tx.insertVerificationRecord({
            userId: referrer.id,
            unlockedVia: 'referrals',
            depositId: null,
            verificationCreditAwarded: false,
            creditAmountUsd: '0',
            unlockedAt: now,
          });
        }
        await tx.updateUser(referrer.id, {
          withdrawalUnlocked: true,
          withdrawalUnlockedVia: 'referrals',
          withdrawalUnlockedAt: now,
        });
        unlockedNow = true;
      }

      return {
        verifiedCount,
        requiredCount: economy.requiredVerifiedReferrals,
        withdrawalUnlocked: referrer.withdrawalUnlocked || unlockedNow,
        unlockedNow,
      };
    });
  }

  /** Rejects explicit attempt to bind/change a referrer post-registration. */
  public assertCannotRebindReferrer(): never {
    throw new BadRequestError(
      'Referrer cannot be set or changed after account registration',
      'REFERRER_IMMUTABLE',
    );
  }
}
