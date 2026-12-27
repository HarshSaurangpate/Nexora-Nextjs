'use client';

import React from 'react';
import { AssignmentStatus, SubmissionStatus } from '@/types';

export function AssignmentStatusBadge({
  status,
}: {
  status?: AssignmentStatus | string | null;
}) {
  const normalized = status || 'published';
  const styles: Record<string, { label: string; cls: string }> = {
    published: {
      label: 'Published',
      cls: 'bg-emerald-500/15 text-[#10B981] border-emerald-500/30',
    },
    draft: {
      label: 'Draft',
      cls: 'bg-amber-500/15 text-[#F59E0B] border-amber-500/30',
    },
    closed: {
      label: 'Closed',
      cls: 'bg-[var(--nx-elevated)] text-[var(--nx-text-secondary)] border-[var(--nx-border)]',
    },
    archived: {
      label: 'Archived',
      cls: 'bg-[var(--nx-bg-secondary)] text-[var(--nx-text-secondary)]/70 border-[var(--nx-border)]',
    },
  };
  const cfg = styles[normalized] ?? styles.published;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}

export function SubmissionStatusBadge({
  status,
  isLate,
}: {
  status?: SubmissionStatus | string | null;
  isLate?: boolean | number | null;
}) {
  const styles: Record<string, { label: string; cls: string }> = {
    not_submitted: {
      label: 'Not Submitted',
      cls: 'bg-[var(--nx-elevated)] text-[var(--nx-text-secondary)] border-[var(--nx-border)]',
    },
    submitted: {
      label: 'Submitted',
      cls: 'bg-[var(--nx-accent-soft)] text-[var(--nx-accent-text)] border-[var(--nx-accent-border)]',
    },
    under_evaluation: {
      label: 'Under Evaluation',
      cls: 'bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)] border-[var(--nx-pill-border)]',
    },
    evaluated: {
      label: 'Evaluated',
      cls: 'bg-emerald-500/15 text-[#10B981] border-emerald-500/30',
    },
    incomplete: {
      label: 'Incomplete',
      cls: 'bg-rose-500/15 text-[#F43F5E] border-rose-500/30',
    },
    needs_resubmission: {
      label: 'Needs Resubmission',
      cls: 'bg-amber-500/15 text-[#F59E0B] border-amber-500/30',
    },
  };

  const cfg = styles[status || 'not_submitted'] ?? styles.not_submitted;
  return (
    <span className="inline-flex items-center gap-1.5 flex-wrap">
      <span
        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}
      >
        {cfg.label}
      </span>
      {Boolean(isLate) && (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-[#F59E0B] border border-amber-500/30">
          Late
        </span>
      )}
    </span>
  );
}

export function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function toProtectedDownloadUrl(
  fileUrl?: string | null,
  download = true
): string | null {
  if (!fileUrl) return null;
  if (fileUrl.startsWith('http://') || fileUrl.startsWith('https://')) {
    return fileUrl;
  }
  const normalized = fileUrl.startsWith('/api/uploads/')
    ? fileUrl
    : fileUrl.startsWith('/uploads/')
      ? `/api${fileUrl}`
      : `/api/uploads/${fileUrl.replace(/^\/+/, '')}`;
  return download ? `${normalized}?download=1` : normalized;
}
