'use client';

import React from 'react';
import { MessageCircle } from 'lucide-react';

export default function ChatEmptyState() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-12">
      <div className="w-16 h-16 rounded-2xl bg-[var(--nx-pill-bg)] border border-[var(--nx-pill-border)] text-[var(--nx-accent-text)] flex items-center justify-center mb-4">
        <MessageCircle className="w-8 h-8" />
      </div>
      <h3 className="text-lg font-bold text-[var(--nx-text-primary)]">
        Start a conversation!
      </h3>
      <p className="text-sm text-[var(--nx-text-secondary)] max-w-md mt-1.5 leading-relaxed">
        Ask a question, share a technical problem, or help your classmates learn
        together.
      </p>
    </div>
  );
}
