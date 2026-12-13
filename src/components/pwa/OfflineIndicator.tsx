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
      className="sticky top-0 z-40 w-full bg-amber-600 text-white text-xs font-semibold px-4 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top,0px))] shadow-sm flex items-center justify-center gap-2 text-center"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>You are offline. Some features may be unavailable.</span>
    </div>
  );
}
