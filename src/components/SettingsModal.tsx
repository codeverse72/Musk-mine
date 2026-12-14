import React, { useEffect } from 'react';
import { Server, Smartphone, Vibrate, X } from 'lucide-react';
import { API_BASE_URL, TELEGRAM_BOT_USERNAME } from '../config/constants';
import { useApp } from '../context/AppContext';

export const SettingsModal: React.FC = () => {
  const {
    settingsOpen,
    setSettingsOpen,
    settings,
    updateSettings,
    user,
    connectionStatus,
  } = useApp();

  useEffect(() => {
    if (!settingsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settingsOpen, setSettingsOpen]);

  if (!settingsOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--background-primary)]/80 backdrop-blur-sm p-0 sm:p-4"
      onClick={() => setSettingsOpen(false)}
    >
      <div
        className="w-full sm:max-w-md max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[var(--border-strong)] bg-[var(--background-card)] p-5 sm:p-6 pb-safe shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-[var(--border-strong)] mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--border-primary)]">
          <h2 id="settings-title" className="font-display text-lg font-bold text-[var(--text-primary)]">
            Settings
          </h2>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            aria-label="Close settings"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--background-elevated)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* Account & Telegram Info */}
          <div className="rounded-2xl border border-[var(--border-primary)] bg-[var(--background-primary)] p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5" />
                Runtime Environment
              </span>
              <span className="font-medium text-[var(--text-primary)]">
                {user?.isTelegramEnvironment ? 'Telegram Mini App' : 'Web Browser'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Account ID</span>
              <span className="font-mono-tabular text-[var(--text-primary)]">{user?.id ?? '—'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Commander Level</span>
              <span className="font-mono-tabular text-[var(--accent-text)]">
                Level {user?.level ?? 1}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5" />
                {API_BASE_URL ? 'API Server' : 'Telegram Bot'}
              </span>
              <span className="font-mono-tabular text-[var(--text-primary)]">
                {API_BASE_URL || `@${TELEGRAM_BOT_USERNAME}`}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Connection</span>
              <span
                className={`font-semibold ${
                  connectionStatus === 'connected'
                    ? 'text-[var(--accent-text)]'
                    : 'text-[var(--status-danger-text)]'
                }`}
              >
                {connectionStatus === 'connected' ? 'Connected' : 'Disconnected'}
              </span>
            </div>
          </div>

          {/* Preferences */}
          <div className="rounded-2xl border border-[var(--border-primary)] bg-[var(--background-primary)] p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Vibrate className="w-4 h-4 text-[var(--accent-text)]" />
                <div>
                  <p className="text-sm font-medium text-[var(--text-primary)]">Haptic Feedback</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Tactile vibration inside Telegram mobile app
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.hapticsEnabled}
                onClick={() => updateSettings({ hapticsEnabled: !settings.hapticsEnabled })}
                className={`w-12 h-7 rounded-full p-1 transition-colors border ${
                  settings.hapticsEnabled
                    ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)]'
                    : 'bg-[var(--background-card)] border-[var(--border-strong)]'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-[var(--color-white)] transition-transform ${
                    settings.hapticsEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
