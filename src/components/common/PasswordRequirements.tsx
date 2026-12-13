'use client';

import { CheckCircle2, Circle } from 'lucide-react';
import { validatePasswordStrength } from '@/lib/auth/password';

export default function PasswordRequirements({ password }: { password: string }) {
  if (!password) return null;
  const { results = [] } = validatePasswordStrength(password);

  return (
    <div className="mt-2 p-3 rounded-xl bg-[var(--nx-bg-secondary)] border border-[var(--nx-border)] space-y-1.5">
      <p className="text-[11px] font-semibold text-[var(--nx-text-secondary)] uppercase tracking-wide">
        Password Requirements
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
        {results.map((rule) => (
          <div
            key={rule.id}
            className={`flex items-center gap-1.5 text-xs ${
              rule.passed
                ? 'text-[#10B981] font-medium'
                : 'text-[var(--nx-text-secondary)]'
            }`}
          >
            {rule.passed ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
            ) : (
              <Circle className="w-3.5 h-3.5 text-[var(--nx-border)] shrink-0" />
            )}
            <span>{rule.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
