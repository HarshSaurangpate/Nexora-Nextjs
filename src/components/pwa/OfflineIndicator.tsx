'use client';

import { WifiOff } from 'lucide-react';
import { usePwa } from './PwaContext';

export default function OfflineIndicator() {
  const { isOnline } = usePwa();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-amber-600 text-white text-xs font-semibold shadow-lg flex items-center gap-2"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>You are offline. Some features are unavailable.</span>
    </div>
  );
}
