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
      aria-label="Install EduSphere application"
      className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] right-3 left-3 sm:left-auto sm:right-4 sm:w-96 z-40 bg-white rounded-2xl shadow-xl border border-slate-200 p-4 animate-in fade-in slide-in-from-bottom-4"
    >
      <div className="flex items-start gap-3">
        <img
          src="/icons/icon-192x192.png"
          alt="EduSphere logo"
          className="w-12 h-12 rounded-xl shrink-0 shadow-2xs"
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Install EduSphere
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                Access courses, assignments, attendance, and assessments right
                from your home screen.
              </p>
            </div>
            <button
              type="button"
              onClick={dismissPrompt}
              aria-label="Dismiss install prompt"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {isIosSafari && !canPromptInstall && (
            <p className="text-[11px] text-indigo-700 bg-indigo-50 rounded-lg px-2.5 py-1.5 mt-2 flex items-center gap-1.5">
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
              className="flex-1 py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Install App
            </button>
            <button
              type="button"
              onClick={dismissPrompt}
              className="py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-xl transition-colors"
            >
              Maybe Later
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
