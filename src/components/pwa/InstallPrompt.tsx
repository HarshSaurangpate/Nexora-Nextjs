'use client';

import { Download, X, Share } from 'lucide-react';
import { usePwa } from './PwaContext';

export default function InstallPrompt() {
  const {
    isInstalled,
    canPromptInstall,
    isIosSafari,
    platform,
    promptDismissed,
    dismissPrompt,
    triggerInstall,
    openInstructions,
  } = usePwa();

  const isRelevant = canPromptInstall || isIosSafari || platform === 'ios';

  if (isInstalled || promptDismissed || !isRelevant) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-label="Install NEXORA application"
      className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] right-3 left-3 sm:left-auto sm:right-4 sm:w-96 z-40 bg-[var(--nx-card)] text-[var(--nx-text-primary)] rounded-2xl shadow-2xl border border-[var(--nx-border)] p-4 animate-in fade-in slide-in-from-bottom-4"
    >
      <div className="flex items-start gap-3">
        <img
          src="/icons/icon-192x192.png"
          alt="NEXORA logo"
          className="w-12 h-12 rounded-xl shrink-0 border border-[var(--nx-border)]"
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[var(--nx-text-primary)]">
                Install NEXORA
              </h3>
              <p className="text-xs text-[var(--nx-text-secondary)] mt-0.5 leading-snug">
                Learn Beyond Boundaries. Access courses, quizzes, and AI right from your home screen.
              </p>
            </div>
            <button
              type="button"
              onClick={dismissPrompt}
              aria-label="Dismiss install prompt"
              className="p-1.5 rounded-lg text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-elevated)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {isIosSafari && !canPromptInstall && (
            <p className="text-[11px] text-[var(--nx-accent-text)] bg-[var(--nx-accent-soft)] border border-[var(--nx-accent-border)] rounded-lg px-2.5 py-1.5 mt-2 flex items-center gap-1.5">
              <Share className="w-3.5 h-3.5 shrink-0" />
              Tap Share → Add to Home Screen
            </p>
          )}

          <div className="flex items-center gap-2 mt-3">
            <button
              type="button"
              onClick={() => {
                if (canPromptInstall) {
                  triggerInstall();
                } else {
                  openInstructions();
                }
              }}
              className="flex-1 nx-btn nx-btn-primary min-h-10 px-3 text-xs"
            >
              <Download className="w-3.5 h-3.5" />
              Install App
            </button>
            <button
              type="button"
              onClick={dismissPrompt}
              className="nx-btn nx-btn-secondary min-h-10 px-3 text-xs font-medium"
            >
              Maybe Later
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
