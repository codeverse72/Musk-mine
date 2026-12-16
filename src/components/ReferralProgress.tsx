import React, { useState } from 'react';
import { Check, Copy, Send, Users } from 'lucide-react';
import { APP_NAME, REQUIRED_VERIFIED_REFERRALS, TELEGRAM_BOT_USERNAME } from '../config/constants';
import { useApp } from '../context/AppContext';
import { useTelegram } from '../hooks/useTelegram';
import { calculateReferralProgress } from '../utils/calculations';

export const ReferralProgress: React.FC = () => {
  const { referralInfo, settings, showToast } = useApp();
  const { haptic, shareReferral } = useTelegram(settings.hapticsEnabled);
  const [copied, setCopied] = useState(false);

  const verifiedCount = referralInfo?.verifiedCount ?? 0;
  const requiredCount = referralInfo?.requiredCount ?? REQUIRED_VERIFIED_REFERRALS;
  const remaining = Math.max(0, requiredCount - verifiedCount);
  const progressPct = calculateReferralProgress(verifiedCount, requiredCount);
  const referralLink = referralInfo?.referralLink ?? `https://t.me/${TELEGRAM_BOT_USERNAME}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      haptic('success');
      showToast('success', 'Referral link copied to clipboard.');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      showToast('error', 'Could not copy link. Please copy manually.');
    }
  };

  const handleShare = () => {
    haptic('light');
    shareReferral(
      referralLink,
      `Join ${APP_NAME} on Telegram and start mining MUSK tokens with orbital rockets!`,
    );
  };

  return (
    <div className="rounded-2xl border border-[var(--border-primary)] bg-[var(--background-card)] p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[var(--accent-tint)] border border-[var(--accent-primary)] text-[var(--text-primary)] flex items-center justify-center shrink-0">
            <Users className="w-4.5 h-4.5" />
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[var(--accent-text)] font-semibold">
              Invite Friends
            </p>
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              INVITE {requiredCount} FRIENDS
            </h3>
          </div>
        </div>

        <span className="font-mono-tabular text-xs font-bold text-[var(--text-primary)]">
          {verifiedCount} / {requiredCount}
        </span>
      </div>

      <p className="mt-3 text-xs text-[var(--text-primary)] font-mono-tabular">
        {verifiedCount} / {requiredCount} VERIFIED INVITES
        <span className="text-[var(--text-secondary)] font-sans">
          {remaining === 0
            ? ' · Requirement satisfied'
            : ` · ${remaining} verified invite${remaining === 1 ? '' : 's'} remaining`}
        </span>
      </p>

      {/* Referral Progress Bar */}
      <div
        role="progressbar"
        aria-valuenow={verifiedCount}
        aria-valuemin={0}
        aria-valuemax={requiredCount}
        aria-label="Verified referral invitations progress"
        className="mt-2.5 h-2.5 w-full rounded-full bg-[var(--background-primary)] border border-[var(--border-primary)] overflow-hidden"
      >
        <div
          className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Referral Link Box */}
      <div className="mt-3.5 rounded-xl border border-[var(--border-primary)] bg-[var(--background-primary)] px-3 py-2.5 text-xs font-mono-tabular text-[var(--text-secondary)] truncate">
        {referralLink}
      </div>

      {/* Actions */}
      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={handleCopy}
          className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--background-primary)] hover:border-[var(--accent-primary)] text-[var(--text-primary)] text-xs font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
        >
          {copied ? (
            <Check className="w-4 h-4 text-[var(--accent-text)]" />
          ) : (
            <Copy className="w-4 h-4 text-[var(--accent-text)]" />
          )}
          <span>{copied ? 'Link Copied' : 'Copy Referral Link'}</span>
        </button>

        <button
          type="button"
          onClick={handleShare}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-[var(--text-primary)] text-xs font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
        >
          <Send className="w-4 h-4" />
          <span>Share on Telegram</span>
        </button>
      </div>

      <p className="mt-3 text-[11px] text-[var(--text-secondary)]">
        Only invitations verified by the backend count toward verified referrals.
      </p>
    </div>
  );
};
