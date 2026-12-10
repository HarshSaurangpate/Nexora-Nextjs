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
      title="Install EduSphere App"
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-100">
          <img
            src="/icons/icon-192x192.png"
            alt="EduSphere Icon"
            className="w-12 h-12 rounded-xl shadow-xs shrink-0"
          />
          <div>
            <p className="text-sm font-bold text-slate-900">EduSphere</p>
            <p className="text-xs text-slate-600">
              Install for quick launch, full-screen focus, and offline fallback.
            </p>
          </div>
        </div>

        {canPromptInstall ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              Your browser supports direct app installation.
            </p>
            <button
              type="button"
              onClick={() => triggerInstall()}
              className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" />
              Install EduSphere Now
            </button>
          </div>
        ) : platform === 'ios' ? (
          <div className="space-y-3 text-sm text-slate-700">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Smartphone className="w-4 h-4 text-indigo-600" />
              <span>Install on iPhone or iPad (Safari)</span>
            </div>
            <ol className="space-y-2.5 text-xs sm:text-sm text-slate-600 bg-slate-50 p-4 rounded-xl border border-slate-200/80">
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Open this site in <strong>Safari</strong> and tap the{' '}
                  <strong className="inline-flex items-center gap-1 text-slate-800">
                    <Share className="w-3.5 h-3.5 text-indigo-600" /> Share
                  </strong>{' '}
                  button in the toolbar.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  Scroll down and tap{' '}
                  <strong className="inline-flex items-center gap-1 text-slate-800">
                    <PlusSquare className="w-3.5 h-3.5 text-indigo-600" /> Add to
                    Home Screen
                  </strong>
                  .
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <span>
                  Tap <strong>Add</strong> in the top-right corner to launch
                  EduSphere from your home screen.
                </span>
              </li>
            </ol>
          </div>
        ) : platform === 'android' ? (
          <div className="space-y-3 text-sm text-slate-700">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Smartphone className="w-4 h-4 text-indigo-600" />
              <span>Install on Android</span>
            </div>
            <ol className="space-y-2 text-xs sm:text-sm text-slate-600 bg-slate-50 p-4 rounded-xl border border-slate-200/80 list-decimal list-inside">
              <li>Open Chrome or Edge menu (three dots in top-right).</li>
              <li>
                Tap <strong>Install app</strong> or{' '}
                <strong>Add to Home screen</strong>.
              </li>
              <li>Confirm by tapping <strong>Install</strong>.</li>
            </ol>
          </div>
        ) : (
          <div className="space-y-3 text-sm text-slate-700">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Monitor className="w-4 h-4 text-indigo-600" />
              <span>Install on Desktop ({platform === 'macos' ? 'macOS' : platform === 'linux' ? 'Linux' : 'Windows'})</span>
            </div>
            <ol className="space-y-2 text-xs sm:text-sm text-slate-600 bg-slate-50 p-4 rounded-xl border border-slate-200/80 list-decimal list-inside">
              <li>
                Use <strong>Google Chrome</strong> or <strong>Microsoft Edge</strong>.
              </li>
              <li>
                Click the <strong>Install EduSphere</strong> icon on the right
                side of the address bar, or open browser menu →{' '}
                <strong>Install EduSphere</strong>.
              </li>
              <li>
                On macOS Safari, choose <strong>File → Add to Dock</strong>.
              </li>
            </ol>
          </div>
        )}

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={closeInstructions}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <X className="w-4 h-4" />
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
