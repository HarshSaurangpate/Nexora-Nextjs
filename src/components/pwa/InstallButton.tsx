'use client';

import { Download } from 'lucide-react';
import { usePwa } from './PwaContext';

export default function InstallButton({
  className = '',
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const { isInstalled, triggerInstall } = usePwa();

  if (isInstalled) return null;

  return (
    <button
      type="button"
      onClick={() => triggerInstall()}
      aria-label="Install NEXORA app"
      className={
        className ||
        'inline-flex items-center gap-1.5 px-3 min-h-9 rounded-xl bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 text-[#A78BFA] border border-[#8B5CF6]/30 text-xs font-semibold transition-colors'
      }
    >
      <Download className="w-3.5 h-3.5 shrink-0" />
      <span>{compact ? 'Install' : 'Install App'}</span>
    </button>
  );
}
