'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export type PlatformKind =
  | 'android'
  | 'ios'
  | 'windows'
  | 'macos'
  | 'linux'
  | 'unknown';

interface PwaContextValue {
  isOnline: boolean;
  isInstalled: boolean;
  canPromptInstall: boolean;
  platform: PlatformKind;
  isIosSafari: boolean;
  promptDismissed: boolean;
  instructionsOpen: boolean;
  updateAvailable: boolean;
  openInstructions: () => void;
  closeInstructions: () => void;
  dismissPrompt: () => void;
  triggerInstall: () => Promise<'accepted' | 'dismissed' | 'instructions'>;
  applyUpdate: () => void;
}

const PwaContext = createContext<PwaContextValue | null>(null);

const DISMISS_STORAGE_KEY = 'edusphere_pwa_install_dismissed_at';
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function detectPlatform(): { platform: PlatformKind; isIosSafari: boolean } {
  if (typeof window === 'undefined') {
    return { platform: 'unknown', isIosSafari: false };
  }
  const ua = window.navigator.userAgent || '';
  const maxTouch = window.navigator.maxTouchPoints || 0;

  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (ua.includes('Mac') && maxTouch > 1);
  if (isIOS) {
    const isSafari =
      /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
    return { platform: 'ios', isIosSafari: isSafari };
  }
  if (/Android/i.test(ua)) return { platform: 'android', isIosSafari: false };
  if (/Windows/i.test(ua)) return { platform: 'windows', isIosSafari: false };
  if (/Macintosh|Mac OS X/i.test(ua))
    return { platform: 'macos', isIosSafari: false };
  if (/Linux/i.test(ua)) return { platform: 'linux', isIosSafari: false };
  return { platform: 'unknown', isIosSafari: false };
}

function checkIsInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  const standaloneMq = window.matchMedia?.('(display-mode: standalone)')?.matches;
  const iosStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone
  );
  return Boolean(standaloneMq || iosStandalone);
}

function wasDismissedRecently(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(DISMISS_STORAGE_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [isOnline, setIsOnline] = useState(true);
  const [isInstalled, setIsInstalled] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [platform, setPlatform] = useState<PlatformKind>('unknown');
  const [isIosSafari, setIsIosSafari] = useState(false);
  const [promptDismissed, setPromptDismissed] = useState(true);
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(
    null
  );

  useEffect(() => {
    queueMicrotask(() => {
      setIsOnline(window.navigator.onLine);
      setIsInstalled(checkIsInstalled());
      const detected = detectPlatform();
      setPlatform(detected.platform);
      setIsIosSafari(detected.isIosSafari);
      setPromptDismissed(wasDismissedRecently());
    });

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setInstructionsOpen(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    // Register Service Worker
    if ('serviceWorker' in navigator) {
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!refreshing) {
          refreshing = true;
          window.location.reload();
        }
      });

      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((reg) => {
          if (reg.waiting) {
            setWaitingWorker(reg.waiting);
            setUpdateAvailable(true);
          }
          reg.addEventListener('updatefound', () => {
            const newWorker = reg.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
              if (
                newWorker.state === 'installed' &&
                navigator.serviceWorker.controller
              ) {
                setWaitingWorker(newWorker);
                setUpdateAvailable(true);
              }
            });
          });
        })
        .catch(() => {
          // Service worker registration skipped if unsupported
        });
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const dismissPrompt = useCallback(() => {
    setPromptDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
  }, []);

  const triggerInstall = useCallback(async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
        setIsInstalled(true);
      }
      return choice.outcome;
    }
    setInstructionsOpen(true);
    return 'instructions' as const;
  }, [deferredPrompt]);

  const applyUpdate = useCallback(() => {
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    } else {
      window.location.reload();
    }
  }, [waitingWorker]);

  return (
    <PwaContext.Provider
      value={{
        isOnline,
        isInstalled,
        canPromptInstall: Boolean(deferredPrompt),
        platform,
        isIosSafari,
        promptDismissed,
        instructionsOpen,
        updateAvailable,
        openInstructions: () => setInstructionsOpen(true),
        closeInstructions: () => setInstructionsOpen(false),
        dismissPrompt,
        triggerInstall,
        applyUpdate,
      }}
    >
      {children}
    </PwaContext.Provider>
  );
}

export function usePwa() {
  const ctx = useContext(PwaContext);
  if (!ctx) {
    throw new Error('usePwa must be used within a PwaProvider');
  }
  return ctx;
}
