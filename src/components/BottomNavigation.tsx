import React from 'react';
import { Coins, LayoutDashboard, Rocket, Wallet } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TabId } from '../types';

interface SideNavItem {
  id: Exclude<TabId, 'fly'>;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const LEFT_TABS: SideNavItem[] = [
  { id: 'home', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'rockets', label: 'Rockets', icon: Rocket },
];

const RIGHT_TABS: SideNavItem[] = [
  { id: 'sell', label: 'Sell', icon: Coins },
  { id: 'withdraw', label: 'Withdraw', icon: Wallet },
];

export const BottomNavigation: React.FC = () => {
  const { activeTab, setActiveTab } = useApp();
  const isFlyActive = activeTab === 'fly';

  const renderSideTab = ({ id, label, icon: Icon }: SideNavItem) => {
    const isActive = activeTab === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => setActiveTab(id)}
        aria-current={isActive ? 'page' : undefined}
        className={`relative min-h-[52px] w-full flex flex-col items-center justify-center gap-1 rounded-xl px-1 transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] ${
          isActive
            ? 'text-[var(--text-primary)] bg-[var(--accent-tint)]'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--background-card)]'
        }`}
      >
        {isActive && (
          <span
            aria-hidden="true"
            className="absolute top-0.5 left-1/2 -translate-x-1/2 w-6 h-0.5 rounded-full bg-[var(--accent-primary)]"
          />
        )}
        <Icon className="w-5 h-5 shrink-0" />
        <span className="text-[11px] font-medium tracking-tight whitespace-nowrap shrink-0 leading-none">
          {label}
        </span>
      </button>
    );
  };

  return (
    <nav
      aria-label="Primary Navigation"
      className="fixed bottom-0 left-0 right-0 z-40 pb-safe bg-[var(--background-primary)]/95 backdrop-blur-lg border-t border-[var(--border-primary)] shadow-[0_-10px_28px_rgba(0,0,0,0.85)]"
    >
      <div className="max-w-xl mx-auto grid grid-cols-5 items-end h-[64px] px-1.5 sm:px-3 gap-0.5 sm:gap-1">
        {LEFT_TABS.map(renderSideTab)}

        {/* Center Elevated Corporate FLY Button */}
        <div className="flex flex-col items-center justify-end h-full pb-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('fly')}
            aria-label="Open FLY Mining Screen"
            aria-current={isFlyActive ? 'page' : undefined}
            className={`relative -mt-6 w-[62px] h-[62px] sm:w-[66px] sm:h-[66px] rounded-full flex flex-col items-center justify-center gap-0.5 bg-[var(--color-black)] border-[3px] transition-all duration-150 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-white)] ${
              isFlyActive
                ? 'border-[var(--accent-primary)] ring-2 ring-[var(--color-white)]/80 shadow-[0_0_24px_rgba(0,82,136,0.7),inset_0_1px_2px_rgba(255,255,255,0.25)]'
                : 'border-[var(--accent-primary)] ring-1 ring-[var(--color-silver)]/45 shadow-[0_6px_18px_rgba(0,82,136,0.45),inset_0_1px_2px_rgba(255,255,255,0.18)] hover:border-[var(--accent-hover)]'
            }`}
          >
            <Rocket className="w-5 h-5 sm:w-6 sm:h-6 text-[var(--color-white)] shrink-0" />
            <span className="font-display text-[10px] font-bold tracking-[0.14em] text-[var(--color-white)] leading-none whitespace-nowrap">
              FLY
            </span>
          </button>
        </div>

        {RIGHT_TABS.map(renderSideTab)}
      </div>
    </nav>
  );
};
