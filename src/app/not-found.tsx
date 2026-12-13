import Link from 'next/link';
import NexoraLogo from '@/components/common/NexoraLogo';

export default function NotFound() {
  return (
    <div className="min-h-dvh bg-[var(--nx-bg-primary)] flex items-center justify-center p-4 pb-safe">
      <div className="max-w-md w-full bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-8 text-center space-y-5 shadow-xl">
        <div className="flex justify-center">
          <NexoraLogo size="md" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">
            Page Not Found
          </h1>
          <p className="text-sm text-[var(--nx-text-secondary)]">
            The page you are looking for does not exist or has been moved.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center justify-center px-5 min-h-11 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl transition-colors"
        >
          Back to NEXORA
        </Link>
      </div>
    </div>
  );
}
