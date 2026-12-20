import { useCallback, useEffect, useState } from 'react';
import {
  detectInstallPlatform,
  detectIosBrowser,
  isStandalonePwa,
  readDismissedTimestamp,
  shouldAutoShowInstallPrompt,
  writeDismissedTimestamp,
  type BeforeInstallPromptEvent,
  type InstallPlatform,
  type IosBrowserKind,
} from '../lib/pwa';

export interface PwaInstallState {
  isStandalone: boolean;
  platform: InstallPlatform;
  iosBrowser: IosBrowserKind;
  canPromptNatively: boolean;
  isOpen: boolean;
  installing: boolean;
  installOutcome: 'accepted' | 'dismissed' | null;
  openModal: () => void;
  dismissModal: () => void;
  triggerNativeInstall: () => Promise<void>;
}

/**
 * Hook de détection PWA + gestion de la modale d'installation (Android natif / iOS guide Safari).
 */
export function usePwaInstall(enabled = true): PwaInstallState {
  const [isStandalone, setIsStandalone] = useState<boolean>(() => isStandalonePwa());
  const [platform] = useState<InstallPlatform>(() =>
    typeof navigator !== 'undefined'
      ? detectInstallPlatform(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)
      : 'desktop'
  );
  const [iosBrowser] = useState<IosBrowserKind>(() =>
    typeof navigator !== 'undefined' ? detectIosBrowser(navigator.userAgent) : 'safari'
  );
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [installOutcome, setInstallOutcome] = useState<'accepted' | 'dismissed' | null>(null);
  const [dismissedAt, setDismissedAt] = useState<number | null>(() => readDismissedTimestamp());

  // Écoute `beforeinstallprompt`, `appinstalled` et le changement de display-mode
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
      setIsOpen(false);
      setInstallOutcome('accepted');
    };

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;
    const handleDisplayModeChange = () => {
      const standalone = isStandalonePwa();
      setIsStandalone(standalone);
      if (standalone) setIsOpen(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    mediaQuery?.addEventListener?.('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mediaQuery?.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  // Ouverture automatique douce (délai 900 ms) lorsque non installé et non masqué récemment
  useEffect(() => {
    if (!enabled) return;

    const shouldShow = shouldAutoShowInstallPrompt({
      isStandalone,
      platform,
      hasNativePrompt: Boolean(deferredPrompt),
      dismissedAt,
    });

    if (!shouldShow) return;

    const timer = window.setTimeout(() => {
      setIsOpen(true);
    }, 900);

    return () => window.clearTimeout(timer);
  }, [enabled, isStandalone, platform, deferredPrompt, dismissedAt]);

  const openModal = useCallback(() => {
    setInstallOutcome(null);
    setIsOpen(true);
  }, []);

  const dismissModal = useCallback(() => {
    const now = Date.now();
    writeDismissedTimestamp(now);
    setDismissedAt(now);
    setIsOpen(false);
  }, []);

  const triggerNativeInstall = useCallback(async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setInstallOutcome(choice.outcome);
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
        setIsOpen(false);
      } else {
        const now = Date.now();
        writeDismissedTimestamp(now);
        setDismissedAt(now);
        setIsOpen(false);
      }
    } finally {
      setInstalling(false);
    }
  }, [deferredPrompt]);

  return {
    isStandalone,
    platform,
    iosBrowser,
    canPromptNatively: Boolean(deferredPrompt),
    isOpen,
    installing,
    installOutcome,
    openModal,
    dismissModal,
    triggerNativeInstall,
  };
}
