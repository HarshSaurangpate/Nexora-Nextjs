'use client';

import Link from 'next/link';
import { WifiOff, RefreshCw } from 'lucide-react';
import NexoraLogo from '@/components/common/NexoraLogo';

export default function OfflinePage() {
  return (
    <div className="min-h-dvh bg-[var(--nx-bg-primary)] flex items-center justify-center p-4 pb-safe">
      <div className="max-w-md w-full bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] shadow-xl p-8 text-center space-y-5">
        <div className="flex justify-center">
          <NexoraLogo size="md" showTagline />
        </div>

        <div className="w-12 h-12 mx-auto rounded-full bg-amber-500/15 border border-amber-500/30 text-[#F59E0B] flex items-center justify-center">
          <WifiOff className="w-6 h-6" />
        </div>

        <div>
          <h1 className="text-xl font-bold text-[var(--nx-text-primary)]">
            You are offline
          </h1>
          <p className="text-sm text-[var(--nx-text-secondary)] mt-1.5 leading-relaxed">
            NEXORA cannot reach the server right now. Courses, assignments,
            quizzes, and AI assistant require an active internet connection.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="flex-1 min-h-11 px-4 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Try Again
          </button>
          <Link
            href="/"
            className="flex-1 min-h-11 px-4 border border-[var(--nx-border)] bg-[var(--nx-elevated)] hover:border-[#8B5CF6]/50 text-[var(--nx-text-primary)] text-sm font-semibold rounded-xl inline-flex items-center justify-center transition-colors"
          >
            Go Home
          </Link>
        </div>
      </div>
    </div>
  );
}
