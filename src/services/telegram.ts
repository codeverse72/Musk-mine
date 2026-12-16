import { APP_NAME } from '../config/constants';

export interface TelegramWebAppUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  language_code?: string;
}

export interface TelegramThemeParams {
  bg_color?: string;
  text_color?: string;
  hint_color?: string;
  link_color?: string;
  button_color?: string;
  button_text_color?: string;
  secondary_bg_color?: string;
}

export interface TelegramWebApp {
  initData: string;
  initDataUnsafe?: {
    user?: TelegramWebAppUser;
    start_param?: string;
  };
  version?: string;
  platform?: string;
  colorScheme?: 'light' | 'dark';
  themeParams?: TelegramThemeParams;
  isExpanded?: boolean;
  viewportHeight?: number;
  viewportStableHeight?: number;
  safeAreaInset?: { top?: number; bottom?: number; left?: number; right?: number };
  contentSafeAreaInset?: { top?: number; bottom?: number; left?: number; right?: number };
  ready: () => void;
  expand: () => void;
  close?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  enableClosingConfirmation?: () => void;
  openTelegramLink?: (url: string) => void;
  openLink?: (url: string) => void;
  onEvent?: (eventType: string, callback: () => void) => void;
  offEvent?: (eventType: string, callback: () => void) => void;
  BackButton?: {
    isVisible: boolean;
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };
  MainButton?: {
    text: string;
    color?: string;
    textColor?: string;
    isVisible: boolean;
    isActive: boolean;
    show: () => void;
    hide: () => void;
    enable: () => void;
    disable: () => void;
    showProgress: (leaveActive?: boolean) => void;
    hideProgress: () => void;
    setText: (text: string) => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };
  HapticFeedback?: {
    impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
    selectionChanged: () => void;
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

export function getTelegramWebApp(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp ?? null;
}

export function isInsideTelegram(): boolean {
  const tg = getTelegramWebApp();
  return Boolean(tg && (tg.initData || tg.initDataUnsafe?.user));
}

export function getTelegramInitData(): string {
  return getTelegramWebApp()?.initData ?? '';
}

export function syncTelegramViewportCss(): void {
  const tg = getTelegramWebApp();
  const root = document.documentElement;
  if (tg?.viewportHeight) {
    root.style.setProperty('--tg-viewport-height', `${tg.viewportHeight}px`);
  }
  if (tg?.viewportStableHeight) {
    root.style.setProperty('--tg-viewport-stable-height', `${tg.viewportStableHeight}px`);
  }
  const safeTop = tg?.contentSafeAreaInset?.top ?? tg?.safeAreaInset?.top;
  const safeBottom = tg?.contentSafeAreaInset?.bottom ?? tg?.safeAreaInset?.bottom;
  if (typeof safeTop === 'number' && safeTop > 0) {
    root.style.setProperty('--tg-safe-top', `${safeTop}px`);
  }
  if (typeof safeBottom === 'number' && safeBottom > 0) {
    root.style.setProperty('--tg-safe-bottom', `${safeBottom}px`);
  }
}

export function initTelegramMiniApp(): () => void {
  const tg = getTelegramWebApp();
  if (!tg) return () => {};

  try {
    tg.ready();
    tg.expand();
    tg.setHeaderColor?.('#000000');
    tg.setBackgroundColor?.('#000000');
    syncTelegramViewportCss();
  } catch {
    // Graceful no-op outside full Telegram WebView
  }

  const handleViewport = () => syncTelegramViewportCss();
  tg.onEvent?.('viewportChanged', handleViewport);
  tg.onEvent?.('safeAreaChanged', handleViewport);

  return () => {
    tg.offEvent?.('viewportChanged', handleViewport);
    tg.offEvent?.('safeAreaChanged', handleViewport);
  };
}

export function triggerHaptic(
  type: 'light' | 'medium' | 'selection' | 'success' | 'error' | 'warning',
  enabled = true,
): void {
  if (!enabled) return;
  const haptics = getTelegramWebApp()?.HapticFeedback;
  if (!haptics) return;

  try {
    if (type === 'selection') {
      haptics.selectionChanged();
    } else if (type === 'success' || type === 'error' || type === 'warning') {
      haptics.notificationOccurred(type);
    } else {
      haptics.impactOccurred(type);
    }
  } catch {
    // Ignore unsupported platform calls
  }
}

export function shareReferralOnTelegram(referralLink: string, text: string): void {
  const tg = getTelegramWebApp();
  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(referralLink)}&text=${encodeURIComponent(text)}`;
  if (tg?.openTelegramLink) {
    tg.openTelegramLink(shareUrl);
    return;
  }
  if (navigator.share) {
    navigator.share({ title: APP_NAME, text, url: referralLink }).catch(() => {
      window.open(shareUrl, '_blank', 'noopener,noreferrer');
    });
    return;
  }
  window.open(shareUrl, '_blank', 'noopener,noreferrer');
}
