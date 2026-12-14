import { useCallback, useEffect } from 'react';
import {
  getTelegramWebApp,
  initTelegramMiniApp,
  isInsideTelegram,
  shareReferralOnTelegram,
  triggerHaptic,
} from '../services/telegram';

export function useTelegram(hapticsEnabled = true) {
  useEffect(() => {
    const cleanup = initTelegramMiniApp();
    return cleanup;
  }, []);

  const haptic = useCallback(
    (type: 'light' | 'medium' | 'selection' | 'success' | 'error' | 'warning') => {
      triggerHaptic(type, hapticsEnabled);
    },
    [hapticsEnabled],
  );

  const useBackButton = useCallback((visible: boolean, onBack: () => void) => {
    const backButton = getTelegramWebApp()?.BackButton;
    if (!backButton) return () => {};

    if (visible) {
      backButton.show();
      backButton.onClick(onBack);
    } else {
      backButton.hide();
    }

    return () => {
      backButton.offClick(onBack);
      if (!visible) backButton.hide();
    };
  }, []);

  const shareReferral = useCallback((link: string, text: string) => {
    shareReferralOnTelegram(link, text);
  }, []);

  return {
    webApp: getTelegramWebApp(),
    isTelegram: isInsideTelegram(),
    haptic,
    useBackButton,
    shareReferral,
  };
}
