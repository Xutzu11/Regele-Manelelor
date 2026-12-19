import { useCallback, useEffect, useState } from 'react';
import type { BeforeInstallPromptEvent } from '../main.js';

export interface PwaInstallState {
  isStandalone: boolean;
  isIos: boolean;
  isAndroid: boolean;
  isMobile: boolean;
  canPromptNative: boolean;
  shouldShowInstallButton: boolean;
  triggerNativeInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    Boolean(nav.standalone) ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches
  );
}

function detectPlatform() {
  if (typeof navigator === 'undefined') return { isIos: false, isAndroid: false, isMobile: false };
  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isMobile = isIos || isAndroid || /Mobile|Tablet/i.test(ua);
  return { isIos, isAndroid, isMobile };
}

export function usePwaInstall(): PwaInstallState {
  const [isStandalone, setIsStandalone] = useState(detectStandalone);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    typeof window !== 'undefined' ? window.__deferredPwaPrompt ?? null : null
  );
  const [{ isIos, isAndroid, isMobile }] = useState(detectPlatform);

  useEffect(() => {
    const onPromptReady = () => {
      setDeferredPrompt(window.__deferredPwaPrompt ?? null);
    };
    const onInstalled = () => {
      window.__deferredPwaPrompt = null;
      setDeferredPrompt(null);
      setIsStandalone(true);
    };

    const mql = window.matchMedia('(display-mode: standalone)');
    const onDisplayChange = () => setIsStandalone(detectStandalone());

    window.addEventListener('regele:pwa-prompt-ready', onPromptReady);
    window.addEventListener('appinstalled', onInstalled);
    mql.addEventListener?.('change', onDisplayChange);

    return () => {
      window.removeEventListener('regele:pwa-prompt-ready', onPromptReady);
      window.removeEventListener('appinstalled', onInstalled);
      mql.removeEventListener?.('change', onDisplayChange);
    };
  }, []);

  const triggerNativeInstall = useCallback(async () => {
    const promptEvt = deferredPrompt ?? window.__deferredPwaPrompt ?? null;
    if (!promptEvt) return 'unavailable' as const;
    try {
      await promptEvt.prompt();
      const choice = await promptEvt.userChoice;
      window.__deferredPwaPrompt = null;
      setDeferredPrompt(null);
      if (choice.outcome === 'accepted') {
        setIsStandalone(true);
      }
      return choice.outcome;
    } catch {
      return 'unavailable' as const;
    }
  }, [deferredPrompt]);

  const canPromptNative = Boolean(deferredPrompt);
  const shouldShowInstallButton = !isStandalone && (canPromptNative || isMobile);

  return {
    isStandalone,
    isIos,
    isAndroid,
    isMobile,
    canPromptNative,
    shouldShowInstallButton,
    triggerNativeInstall,
  };
}
