'use client';

import React from 'react';
import { User, Calendar, Activity, Trash2 } from 'lucide-react';
import { QuestionBankItem } from '@/types';

interface QuestionCardProps {
  question: QuestionBankItem;
  currentUserId: number;
  onDelete?: (question: QuestionBankItem) => void;
}

export default function QuestionCard({
  question,
  currentUserId,
  onDelete,
}: QuestionCardProps) {
  const isOwner = question.created_by === currentUserId;
  const options: Array<{ key: 'A' | 'B' | 'C' | 'D'; text: string }> = [
    { key: 'A', text: question.option_a },
    { key: 'B', text: question.option_b },
    { key: 'C', text: question.option_c },
    { key: 'D', text: question.option_d },
  ];

  return (
    <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] hover:border-[var(--nx-border-light)] p-5 flex flex-col justify-between gap-4 transition-colors">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {question.course_code && (
              <span className="px-2.5 py-0.5 rounded-lg bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)] border border-[var(--nx-pill-border)] text-xs font-semibold">
                {question.course_code}
              </span>
            )}
            {question.subject_title && (
              <span className="px-2.5 py-0.5 rounded-lg bg-[var(--nx-accent-soft)] text-[var(--nx-accent-text)] border border-[var(--nx-accent-border)] text-xs font-medium">
                {question.subject_title}
              </span>
            )}
            {question.topic && question.topic !== question.subject_title && (
              <span className="px-2.5 py-0.5 rounded-lg bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[var(--nx-text-secondary)] text-xs font-medium">
                {question.topic}
              </span>
            )}
            {isOwner && (
              <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-[#10B981] border border-emerald-500/30 text-[11px] font-semibold">
                Added by You
              </span>
            )}
          </div>

          {isOwner && onDelete && (
            <button
              type="button"
              onClick={() => onDelete(question)}
              className="p-1.5 rounded-lg text-[var(--nx-text-secondary)] hover:text-[#F43F5E] hover:bg-rose-500/15 transition-colors shrink-0"
              title="Delete your question"
              aria-label="Delete your question"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        <h3 className="text-sm sm:text-base font-semibold text-[var(--nx-text-primary)] leading-snug">
          {question.question_text}
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {options.map((opt) => (
            <div
              key={opt.key}
              className="px-3 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-elevated)] text-xs sm:text-sm text-[var(--nx-text-primary)] flex items-start gap-2"
            >
              <span className="font-bold text-[var(--nx-accent-text)] shrink-0">
                {opt.key}.
              </span>
              <span className="break-words">{opt.text}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="pt-3 border-t border-[var(--nx-border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--nx-text-secondary)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1 font-medium text-[var(--nx-text-primary)]">
            <User className="w-3.5 h-3.5 text-[var(--nx-text-secondary)]" />
            {question.uploader_name || 'Student'}
          </span>
          <span className="inline-flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 text-[var(--nx-text-secondary)]" />
            {new Date(question.created_at).toLocaleDateString()}
          </span>
        </div>

        <span className="inline-flex items-center gap-1 text-[var(--nx-text-secondary)] font-medium">
          <Activity className="w-3.5 h-3.5 text-[var(--nx-accent-text)]" />
          {question.attempt_count ?? 0} quiz attempt
          {(question.attempt_count ?? 0) === 1 ? '' : 's'}
        </span>
      </div>
    </div>
  );
}
