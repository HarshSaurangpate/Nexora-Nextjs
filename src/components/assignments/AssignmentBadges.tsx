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
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    draft: {
      label: 'Draft',
      cls: 'bg-amber-50 text-amber-700 border-amber-200',
    },
    closed: {
      label: 'Closed',
      cls: 'bg-slate-100 text-slate-700 border-slate-300',
    },
    archived: {
      label: 'Archived',
      cls: 'bg-zinc-100 text-zinc-500 border-zinc-200',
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
      cls: 'bg-slate-100 text-slate-600 border-slate-200',
    },
    submitted: {
      label: 'Submitted',
      cls: 'bg-blue-50 text-blue-700 border-blue-200',
    },
    under_evaluation: {
      label: 'Under Evaluation',
      cls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    },
    evaluated: {
      label: 'Evaluated',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    incomplete: {
      label: 'Incomplete',
      cls: 'bg-rose-50 text-rose-700 border-rose-200',
    },
    needs_resubmission: {
      label: 'Needs Resubmission',
      cls: 'bg-amber-50 text-amber-800 border-amber-300',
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
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-orange-50 text-orange-700 border border-orange-200">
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
