import React from 'react';
import { Settings } from 'lucide-react';
import { APP_NAME } from '../config/constants';
import { useApp } from '../context/AppContext';

export const Header: React.FC = () => {
  const { user, setSettingsOpen } = useApp();

  const initials = (user?.displayName || 'ML')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 pt-safe bg-[var(--background-primary)]/95 backdrop-blur-md border-b border-[var(--border-primary)]">
      <div className="max-w-6xl mx-auto px-4 h-13 flex items-center justify-between gap-4">
        {/* Brand Mark */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-[var(--background-card)] border border-[var(--accent-primary)] flex items-center justify-center shrink-0">
            <svg
              viewBox="0 0 24 24"
              className="w-4.5 h-4.5 text-[var(--text-primary)]"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M12 2.5C14.8 5.5 16 9.5 16 14.5L12 17.5L8 14.5C8 9.5 9.2 5.5 12 2.5Z"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
              <path d="M8 13L4.5 16.5L8 16.5" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
              <path d="M16 13L19.5 16.5L16 16.5" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
              <circle cx="12" cy="10" r="1.5" fill="var(--accent-text)" />
              <path d="M10.5 20L12 22L13.5 20" stroke="var(--accent-text)" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </div>
          <span className="font-display text-base sm:text-lg font-bold tracking-wider text-[var(--text-primary)] whitespace-nowrap">
            {APP_NAME}
          </span>
        </div>

        {/* User Profile & Settings */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0 pr-1">
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.displayName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-[var(--border-strong)] shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-[var(--background-card)] border border-[var(--border-strong)] flex items-center justify-center text-xs font-semibold text-[var(--text-primary)] shrink-0">
                {initials}
              </div>
            )}
            <div className="min-w-0 text-right hidden xs:block sm:block">
              <p className="text-xs font-medium text-[var(--text-primary)] truncate max-w-[120px] sm:max-w-[160px]">
                {user?.username || 'Connecting...'}
              </p>
              <p className="text-[11px] font-mono-tabular text-[var(--text-secondary)] truncate">
                {user?.id ?? 'ID —'}
              </p>
            </div>
            <div className="min-w-0 text-right xs:hidden">
              <p className="text-xs font-medium text-[var(--text-primary)] truncate max-w-[84px]">
                {user?.username || user?.id || 'Miner'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Open settings"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--background-card)] active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </div>
    </header>
  );
};
