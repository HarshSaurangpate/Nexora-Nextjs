'use client';

import { useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { usePwa } from './PwaContext';

export default function UpdateAvailable() {
  const { updateAvailable, applyUpdate } = usePwa();
  const [dismissed, setDismissed] = useState(false);

  if (!updateAvailable || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] left-3 right-3 sm:right-auto sm:left-4 z-40 bg-[var(--nx-elevated)] text-[var(--nx-text-primary)] rounded-2xl shadow-2xl px-4 py-3 flex items-center gap-3 sm:max-w-sm border border-[var(--nx-border)]"
    >
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold">NEXORA update available</p>
        <p className="text-[11px] text-[var(--nx-text-secondary)] leading-snug">
          New version ready. Finish active forms or quizzes before reloading.
        </p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={applyUpdate}
          className="px-3 min-h-10 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss update notification"
          className="min-h-10 min-w-10 inline-flex items-center justify-center rounded-xl text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] hover:bg-[var(--nx-card)] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
