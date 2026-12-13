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
            <p className="text-[11px] text-[#22D3EE] bg-[#22D3EE]/10 border border-[#22D3EE]/25 rounded-lg px-2.5 py-1.5 mt-2 flex items-center gap-1.5">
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
              className="flex-1 min-h-10 px-3 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Install App
            </button>
            <button
              type="button"
              onClick={dismissPrompt}
              className="min-h-10 px-3 bg-[var(--nx-elevated)] hover:border-[#8B5CF6]/50 border border-[var(--nx-border)] text-[var(--nx-text-secondary)] text-xs font-medium rounded-xl transition-colors"
            >
              Maybe Later
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
