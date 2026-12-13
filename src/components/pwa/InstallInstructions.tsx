'use client';

import { Download, Smartphone, Share, Monitor, X, PlusSquare } from 'lucide-react';
import Modal from '@/components/common/Modal';
import { usePwa } from './PwaContext';

export default function InstallInstructions() {
  const {
    instructionsOpen,
    closeInstructions,
    platform,
    canPromptInstall,
    triggerInstall,
  } = usePwa();

  return (
    <Modal
      isOpen={instructionsOpen}
      onClose={closeInstructions}
      title="Install NEXORA App"
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 p-3.5 rounded-xl bg-[#8B5CF6]/10 border border-[#8B5CF6]/30">
          <img
            src="/icons/icon-192x192.png"
            alt="NEXORA Icon"
            className="w-12 h-12 rounded-xl border border-[var(--nx-border)] shrink-0"
          />
          <div>
            <p className="text-sm font-bold text-[var(--nx-text-primary)]">NEXORA</p>
            <p className="text-xs text-[var(--nx-text-secondary)]">
              Install for quick launch, full-screen focus, and offline fallback.
            </p>
          </div>
        </div>

        {canPromptInstall ? (
          <div className="space-y-3">
            <p className="text-sm text-[var(--nx-text-secondary)]">
              Your browser supports direct app installation.
            </p>
            <button
              type="button"
              onClick={() => triggerInstall()}
              className="w-full min-h-11 px-4 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" />
              Install NEXORA Now
            </button>
          </div>
        ) : platform === 'ios' ? (
          <div className="space-y-3 text-sm text-[var(--nx-text-secondary)]">
            <div className="flex items-center gap-2 font-semibold text-[var(--nx-text-primary)]">
              <Smartphone className="w-4 h-4 text-[#8B5CF6]" />
              <span>Install on iPhone or iPad (Safari)</span>
            </div>
            <ol className="space-y-2.5 text-xs sm:text-sm text-[var(--nx-text-secondary)] bg-[var(--nx-bg-secondary)] p-4 rounded-xl border border-[var(--nx-border)]">
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#8B5CF6] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Open this site in <strong className="text-[var(--nx-text-primary)]">Safari</strong> and tap the{' '}
                  <strong className="inline-flex items-center gap-1 text-[var(--nx-text-primary)]">
                    <Share className="w-3.5 h-3.5 text-[#22D3EE]" /> Share
                  </strong>{' '}
                  button in the toolbar.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#8B5CF6] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  Scroll down and tap{' '}
                  <strong className="inline-flex items-center gap-1 text-[var(--nx-text-primary)]">
                    <PlusSquare className="w-3.5 h-3.5 text-[#22D3EE]" /> Add to Home Screen
                  </strong>
                  .
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#8B5CF6] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <span>
                  Tap <strong className="text-[var(--nx-text-primary)]">Add</strong> in the top-right corner to launch
                  NEXORA from your home screen.
                </span>
              </li>
            </ol>
          </div>
        ) : platform === 'android' ? (
          <div className="space-y-3 text-sm text-[var(--nx-text-secondary)]">
            <div className="flex items-center gap-2 font-semibold text-[var(--nx-text-primary)]">
              <Smartphone className="w-4 h-4 text-[#8B5CF6]" />
              <span>Install on Android</span>
            </div>
            <ol className="space-y-2 text-xs sm:text-sm text-[var(--nx-text-secondary)] bg-[var(--nx-bg-secondary)] p-4 rounded-xl border border-[var(--nx-border)] list-decimal list-inside">
              <li>Open Chrome or Edge menu (three dots in top-right).</li>
              <li>
                Tap <strong className="text-[var(--nx-text-primary)]">Install app</strong> or{' '}
                <strong className="text-[var(--nx-text-primary)]">Add to Home screen</strong>.
              </li>
              <li>Confirm by tapping <strong className="text-[var(--nx-text-primary)]">Install</strong>.</li>
            </ol>
          </div>
        ) : (
          <div className="space-y-3 text-sm text-[var(--nx-text-secondary)]">
            <div className="flex items-center gap-2 font-semibold text-[var(--nx-text-primary)]">
              <Monitor className="w-4 h-4 text-[#8B5CF6]" />
              <span>Install on Desktop ({platform === 'macos' ? 'macOS' : platform === 'linux' ? 'Linux' : 'Windows'})</span>
            </div>
            <ol className="space-y-2 text-xs sm:text-sm text-[var(--nx-text-secondary)] bg-[var(--nx-bg-secondary)] p-4 rounded-xl border border-[var(--nx-border)] list-decimal list-inside">
              <li>
                Use <strong className="text-[var(--nx-text-primary)]">Google Chrome</strong> or <strong className="text-[var(--nx-text-primary)]">Microsoft Edge</strong>.
              </li>
              <li>
                Click the <strong className="text-[var(--nx-text-primary)]">Install NEXORA</strong> icon on the right
                side of the address bar, or open browser menu →{' '}
                <strong className="text-[var(--nx-text-primary)]">Install NEXORA</strong>.
              </li>
              <li>
                On macOS Safari, choose <strong className="text-[var(--nx-text-primary)]">File → Add to Dock</strong>.
              </li>
            </ol>
          </div>
        )}

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={closeInstructions}
            className="px-4 min-h-10 rounded-xl bg-[var(--nx-elevated)] hover:border-[#8B5CF6]/50 border border-[var(--nx-border)] text-[var(--nx-text-primary)] text-sm font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <X className="w-4 h-4" />
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
