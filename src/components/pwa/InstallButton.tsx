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
      aria-label="Install EduSphere app"
      className={
        className ||
        'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition-colors'
      }
    >
      <Download className="w-3.5 h-3.5 shrink-0" />
      <span>{compact ? 'Install' : 'Install App'}</span>
    </button>
  );
}
