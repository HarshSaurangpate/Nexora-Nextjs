import React from 'react';
import { Inbox, LucideIcon } from 'lucide-react';

export default function EmptyState({
  icon: Icon = Inbox,
  title = 'No data found',
  description,
  action,
}: {
  icon?: LucideIcon;
  title?: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-4 bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)]">
      <div className="w-12 h-12 rounded-xl bg-[var(--nx-pill-bg)] border border-[var(--nx-pill-border)] text-[var(--nx-accent-text)] flex items-center justify-center mb-3">
        <Icon className="w-6 h-6" />
      </div>
      <h3 className="text-base font-semibold text-[var(--nx-text-primary)]">
        {title}
      </h3>
      {description && (
        <p className="text-sm text-[var(--nx-text-secondary)] mt-1 max-w-sm">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
