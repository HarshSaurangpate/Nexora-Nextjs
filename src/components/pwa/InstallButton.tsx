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
        'nx-btn nx-btn-primary px-3 min-h-9 text-xs'
      }
    >
      <Download className="w-3.5 h-3.5 shrink-0" />
      <span>{compact ? 'Install' : 'Install App'}</span>
    </button>
  );
}
