import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BottomNavigation } from './components/BottomNavigation';
import { ConnectionBanner } from './components/ConnectionBanner';
import { Header } from './components/Header';
import { RocketUpgradeModal } from './components/RocketUpgradeModal';
import { SettingsModal } from './components/SettingsModal';
import { ToastBanner } from './components/ToastBanner';
import { AppProvider, useApp } from './context/AppContext';
import { Dashboard } from './pages/Dashboard';
import { Fly } from './pages/Fly';
import { Rockets } from './pages/Rockets';
import { Sell } from './pages/Sell';
import { Withdraw } from './pages/Withdraw';

const MainShell: React.FC = () => {
  const { activeTab, isLoading } = useApp();

  return (
    <div className="min-h-screen bg-[var(--background-primary)] text-[var(--text-primary)] flex flex-col">
      <Header />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 pt-4 pb-28">
        <ConnectionBanner />

        {isLoading ? (
          <div className="space-y-4 animate-pulse" aria-label="Loading mining dashboard">
            <div className="h-40 rounded-3xl bg-[var(--background-card)] border border-[var(--border-primary)]" />
            <div className="grid grid-cols-2 gap-3.5">
              <div className="h-24 rounded-2xl bg-[var(--background-card)] border border-[var(--border-primary)]" />
              <div className="h-24 rounded-2xl bg-[var(--background-card)] border border-[var(--border-primary)]" />
            </div>
            <div className="h-28 rounded-2xl bg-[var(--background-card)] border border-[var(--border-primary)]" />
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeTab === 'home' && <Dashboard />}
              {activeTab === 'rockets' && <Rockets />}
              {activeTab === 'fly' && <Fly />}
              {activeTab === 'sell' && <Sell />}
              {activeTab === 'withdraw' && <Withdraw />}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      <BottomNavigation />
      <RocketUpgradeModal />
      <SettingsModal />
      <ToastBanner />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainShell />
    </AppProvider>
  );
}
