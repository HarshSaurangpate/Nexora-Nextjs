'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-toastify';
import {
  ShieldAlert,
  Ban,
  Unlock,
  History,
  CheckCircle2,
  XCircle,
  BookOpen,
} from 'lucide-react';
import Modal from '@/components/common/Modal';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import Loader from '@/components/common/Loader';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import {
  ChatBlockedUserItem,
  ChatModerationLogItem,
  ChatReportItem,
} from '@/types';

interface ModerationPanelProps {
  isOpen: boolean;
  onClose: () => void;
  courseId: number;
  courseTitle: string;
  onModerationChanged: () => void;
}

export default function ModerationPanel({
  isOpen,
  onClose,
  courseId,
  courseTitle,
  onModerationChanged,
}: ModerationPanelProps) {
  const [tab, setTab] = useState<'reports' | 'blocked' | 'logs' | 'guidelines'>(
    'reports'
  );
  const [reports, setReports] = useState<ChatReportItem[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<ChatBlockedUserItem[]>([]);
  const [logs, setLogs] = useState<ChatModerationLogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    title: string;
    message: string;
    confirmText: string;
    onExecute: () => Promise<void>;
  } | null>(null);

  const fetchTabData = useCallback(async () => {
    if (!isOpen || !courseId || tab === 'guidelines') return;
    setLoading(true);
    try {
      if (tab === 'reports') {
        const res = await apiClient.get<ChatReportItem[]>(
          `/chat/moderation/reports?courseId=${courseId}`
        );
        if (res.success && res.data) setReports(res.data);
      } else if (tab === 'blocked') {
        const res = await apiClient.get<ChatBlockedUserItem[]>(
          `/chat/moderation/blocked-users?courseId=${courseId}&history=true`
        );
        if (res.success && res.data) setBlockedUsers(res.data);
      } else {
        const res = await apiClient.get<ChatModerationLogItem[]>(
          `/chat/moderation/logs?courseId=${courseId}`
        );
        if (res.success && res.data) setLogs(res.data);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load moderation data'));
    } finally {
      setLoading(false);
    }
  }, [isOpen, courseId, tab]);

  useEffect(() => {
    if (!isOpen || !courseId || tab === 'guidelines') return;
    let active = true;
    (async () => {
      setLoading(true);
      try {
        if (tab === 'reports') {
          const res = await apiClient.get<ChatReportItem[]>(
            `/chat/moderation/reports?courseId=${courseId}`
          );
          if (active && res.success && res.data) setReports(res.data);
        } else if (tab === 'blocked') {
          const res = await apiClient.get<ChatBlockedUserItem[]>(
            `/chat/moderation/blocked-users?courseId=${courseId}&history=true`
          );
          if (active && res.success && res.data) setBlockedUsers(res.data);
        } else {
          const res = await apiClient.get<ChatModerationLogItem[]>(
            `/chat/moderation/logs?courseId=${courseId}`
          );
          if (active && res.success && res.data) setLogs(res.data);
        }
      } catch (err) {
        if (active) {
          toast.error(
            extractErrorMessage(err, 'Failed to load moderation data')
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isOpen, courseId, tab]);

  const handleReviewReport = async (
    report: ChatReportItem,
    options: {
      status: 'resolved' | 'rejected' | 'under_review';
      deleteMessage?: boolean;
      blockStudent?: boolean;
    }
  ) => {
    setProcessingId(report.id);
    try {
      await apiClient.patch(`/chat/moderation/reports/${report.id}`, {
        status: options.status,
        delete_message: Boolean(options.deleteMessage),
        block_student: Boolean(options.blockStudent),
        block_reason: options.blockStudent
          ? `Blocked following ${report.reason.replace('_', ' ')} report`
          : undefined,
      });
      toast.success('Report action applied');
      fetchTabData();
      onModerationChanged();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update report'));
    } finally {
      setProcessingId(null);
    }
  };

  const handleUnblock = async (blockId: number) => {
    setProcessingId(blockId);
    try {
      await apiClient.delete(`/chat/moderation/block/${blockId}`);
      toast.success('Student unblocked from course chat');
      fetchTabData();
      onModerationChanged();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to unblock student'));
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Chat Moderation — ${courseTitle}`}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="inline-flex flex-wrap bg-[var(--nx-bg-secondary)] border border-[var(--nx-border)] p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
              tab === 'reports'
                ? 'bg-[#8B5CF6] text-white'
                : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Reported Messages
          </button>
          <button
            type="button"
            onClick={() => setTab('blocked')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
              tab === 'blocked'
                ? 'bg-[#8B5CF6] text-white'
                : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]'
            }`}
          >
            <Ban className="w-3.5 h-3.5" />
            Blocked Students
          </button>
          <button
            type="button"
            onClick={() => setTab('logs')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
              tab === 'logs'
                ? 'bg-[#8B5CF6] text-white'
                : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Moderation History
          </button>
          <button
            type="button"
            onClick={() => setTab('guidelines')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
              tab === 'guidelines'
                ? 'bg-[#8B5CF6] text-white'
                : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Community Guidelines
          </button>
        </div>

        {loading && tab !== 'guidelines' ? (
          <Loader text="Loading moderation panel..." />
        ) : tab === 'reports' ? (
          reports.length === 0 ? (
            <p className="text-sm text-[var(--nx-text-secondary)] text-center py-8 border border-dashed border-[var(--nx-border)] rounded-xl">
              No reported messages in this course.
            </p>
          ) : (
            <div className="space-y-3">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-[#F59E0B] border border-amber-500/30 font-semibold capitalize">
                        {rep.reason.replace('_', ' ')}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[var(--nx-text-primary)] font-semibold capitalize">
                        {rep.status.replace('_', ' ')}
                      </span>
                      {rep.course_code && (
                        <span className="px-2 py-0.5 rounded-full bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30 font-semibold">
                          {rep.course_code}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-[var(--nx-text-secondary)]">
                      {new Date(rep.created_at).toLocaleString()}
                    </span>
                  </div>

                  <p className="text-xs text-[var(--nx-text-secondary)]">
                    Reported by <strong className="text-[var(--nx-text-primary)]">{rep.reporter_name}</strong> against{' '}
                    <strong className="text-[var(--nx-text-primary)]">{rep.sender_name}</strong>
                  </p>

                  <div className="p-3 rounded-lg bg-[var(--nx-card)] border border-[var(--nx-border)] text-xs text-[var(--nx-text-primary)]">
                    {rep.message_is_deleted
                      ? '[Message already deleted]'
                      : rep.message_content}
                  </div>

                  {rep.description && (
                    <p className="text-xs text-[var(--nx-text-secondary)]">
                      Note: {rep.description}
                    </p>
                  )}

                  {(rep.status === 'pending' || rep.status === 'under_review') && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={processingId === rep.id}
                        onClick={() =>
                          setPendingAction({
                            title: 'Delete Message & Resolve Report',
                            message: `Delete "${rep.sender_name}"'s reported message from ${courseTitle} and mark this report resolved?`,
                            confirmText: 'Delete & Resolve',
                            onExecute: () =>
                              handleReviewReport(rep, {
                                status: 'resolved',
                                deleteMessage: true,
                              }),
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#F43F5E] hover:bg-rose-600 text-white text-xs font-semibold"
                      >
                        Delete &amp; Resolve
                      </button>
                      <button
                        type="button"
                        disabled={processingId === rep.id}
                        onClick={() =>
                          setPendingAction({
                            title: 'Delete Message & Block Student',
                            message: `Delete this message and block ${rep.sender_name} from participating in ${courseTitle} chat?`,
                            confirmText: 'Delete & Block',
                            onExecute: () =>
                              handleReviewReport(rep, {
                                status: 'resolved',
                                deleteMessage: true,
                                blockStudent: true,
                              }),
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-[var(--nx-elevated)] hover:border-[#F43F5E]/50 border border-[var(--nx-border)] text-[var(--nx-text-primary)] text-xs font-semibold"
                      >
                        Delete + Block Student
                      </button>
                      <button
                        type="button"
                        disabled={processingId === rep.id}
                        onClick={() =>
                          handleReviewReport(rep, { status: 'resolved' })
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#10B981] hover:bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                      </button>
                      <button
                        type="button"
                        disabled={processingId === rep.id}
                        onClick={() =>
                          handleReviewReport(rep, { status: 'rejected' })
                        }
                        className="px-3 py-1.5 rounded-lg bg-[var(--nx-elevated)] text-[var(--nx-text-secondary)] border border-[var(--nx-border)] text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )
        ) : tab === 'blocked' ? (
          blockedUsers.length === 0 ? (
            <p className="text-sm text-[var(--nx-text-secondary)] text-center py-8 border border-dashed border-[var(--nx-border)] rounded-xl">
              No blocked students in this course.
            </p>
          ) : (
            <div className="space-y-2.5">
              {blockedUsers.map((blk) => {
                const active = Boolean(blk.is_active);
                return (
                  <div
                    key={blk.id}
                    className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[var(--nx-text-primary)]">
                          {blk.student_name}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            active
                              ? 'bg-rose-500/15 text-[#F43F5E]'
                              : 'bg-[var(--nx-elevated)] text-[var(--nx-text-secondary)]'
                          }`}
                        >
                          {active ? 'Blocked' : 'Unblocked'}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--nx-text-secondary)]">{blk.student_email}</p>
                      <p className="text-xs text-[var(--nx-text-primary)]">
                        <strong>Reason:</strong> {blk.reason}
                      </p>
                      <p className="text-[11px] text-[var(--nx-text-secondary)]/80">
                        Blocked {new Date(blk.blocked_at).toLocaleString()}
                        {blk.unblocked_at
                          ? ` • Unblocked ${new Date(
                              blk.unblocked_at
                            ).toLocaleString()}`
                          : ''}
                      </p>
                    </div>

                    {active && (
                      <button
                        type="button"
                        disabled={processingId === blk.id}
                        onClick={() =>
                          setPendingAction({
                            title: 'Unblock Student',
                            message: `Restore chat participation for ${blk.student_name} in ${blk.course_title || courseTitle}?`,
                            confirmText: 'Unblock Student',
                            onExecute: () => handleUnblock(blk.id),
                          })
                        }
                        className="px-3.5 py-2 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-center shrink-0"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        Unblock Student
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : tab === 'guidelines' ? (
          <div className="space-y-3 text-xs sm:text-sm text-[var(--nx-text-secondary)]">
            <div className="p-4 rounded-xl border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 space-y-1.5">
              <h4 className="font-bold text-[#A78BFA]">
                NEXORA Course Community Standards
              </h4>
              <p className="text-[var(--nx-text-secondary)] leading-relaxed">
                This community room is shared by enrolled students and assigned
                instructors for {courseTitle} to collaborate respectfully on
                course concepts, technical doubts, and peer solutions.
              </p>
            </div>
            <ul className="space-y-2 p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] list-disc list-inside text-xs text-[var(--nx-text-secondary)] leading-relaxed">
              <li>
                <strong className="text-[var(--nx-text-primary)]">Respectful Conduct:</strong> Abusive language,
                harassment, hate speech, and personal attacks are strictly
                prohibited and filtered server-side.
              </li>
              <li>
                <strong className="text-[var(--nx-text-primary)]">Academic Integrity &amp; Accuracy:</strong> Share
                verifiable code snippets, clear explanations, and safe HTTPS
                documentation links; avoid misinformation or spam.
              </li>
              <li>
                <strong className="text-[var(--nx-text-primary)]">Doubt Resolution:</strong> Reply directly to doubts.
                Original authors and instructors can mark{' '}
                <em>Accepted Solutions</em>, and instructors can badge answers
                as <em>Verified by Teacher</em>.
              </li>
              <li>
                <strong className="text-[var(--nx-text-primary)]">Course-Scoped Moderation:</strong> Blocking restricts
                participation only inside this course&apos;s chat room and does
                not suspend a student&apos;s LMS account or other courses. All
                moderation actions are logged for accountability.
              </li>
            </ul>
          </div>
        ) : logs.length === 0 ? (
          <p className="text-sm text-[var(--nx-text-secondary)] text-center py-8 border border-dashed border-[var(--nx-border)] rounded-xl">
            No moderation history recorded yet.
          </p>
        ) : (
          <div className="space-y-2">
            {logs.map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <span className="font-bold uppercase tracking-wider text-[#22D3EE]">
                    {log.action.replace('_', ' ')}
                  </span>
                  {log.target_user_name && (
                    <span className="text-[var(--nx-text-primary)]">
                      {' '}
                      • User: <strong>{log.target_user_name}</strong>
                    </span>
                  )}
                  {log.actor_name && (
                    <span className="text-[var(--nx-text-secondary)]">
                      {' '}
                      (by {log.actor_name})
                    </span>
                  )}
                  {log.details && (
                    <p className="text-[var(--nx-text-secondary)] mt-0.5">{log.details}</p>
                  )}
                </div>
                <span className="text-[11px] text-[var(--nx-text-secondary)]/80">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={Boolean(pendingAction)}
        onClose={() => setPendingAction(null)}
        onConfirm={async () => {
          if (!pendingAction) return;
          const act = pendingAction.onExecute;
          setPendingAction(null);
          await act();
        }}
        title={pendingAction?.title || 'Confirm Action'}
        message={pendingAction?.message || ''}
        confirmText={pendingAction?.confirmText || 'Confirm'}
      />
    </Modal>
  );
}
