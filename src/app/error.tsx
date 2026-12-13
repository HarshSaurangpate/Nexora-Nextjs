'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Application error:', error);
  }, [error]);

  return (
    <div className="min-h-dvh bg-[var(--nx-bg-primary)] flex items-center justify-center p-4 pb-safe">
      <div className="max-w-md w-full bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-8 text-center space-y-4 shadow-xl">
        <div className="w-12 h-12 mx-auto rounded-full bg-rose-500/15 text-[#F43F5E] border border-rose-500/30 flex items-center justify-center">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-bold text-[var(--nx-text-primary)]">
          Something went wrong
        </h1>
        <p className="text-sm text-[var(--nx-text-secondary)]">
          An unexpected error occurred while rendering this page.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <button
            type="button"
            onClick={reset}
            className="flex-1 min-h-11 px-4 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Try Again
          </button>
          <Link
            href="/"
            className="flex-1 min-h-11 px-4 border border-[var(--nx-border)] bg-[var(--nx-elevated)] hover:border-[#8B5CF6]/50 text-[var(--nx-text-primary)] text-sm font-semibold rounded-xl inline-flex items-center justify-center transition-colors"
          >
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}
