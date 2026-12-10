'use client';

import { RefreshCw } from 'lucide-react';
import { usePwa } from './PwaContext';

export default function UpdateAvailable() {
  const { updateAvailable, applyUpdate } = usePwa();

  if (!updateAvailable) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 bg-slate-900 text-white rounded-2xl shadow-xl px-4 py-3 flex items-center gap-3 max-w-sm"
    >
      <div className="flex-1">
        <p className="text-xs font-semibold">Update available</p>
        <p className="text-[11px] text-slate-300">
          A newer version of EduSphere is ready.
        </p>
      </div>
      <button
        type="button"
        onClick={applyUpdate}
        className="px-3 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        Refresh
      </button>
    </div>
  );
}
