'use client';

import React, { useState } from 'react';
import { toast } from 'react-toastify';
import { Ban } from 'lucide-react';
import Modal from '@/components/common/Modal';
import { apiClient, extractErrorMessage } from '@/lib/api/client';

export interface BlockTargetStudent {
  courseId: number;
  courseTitle: string;
  studentId: number;
  studentName: string;
}

export default function BlockStudentDialog({
  target,
  onClose,
  onBlocked,
}: {
  target: BlockTargetStudent | null;
  onClose: () => void;
  onBlocked: () => void;
}) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target || reason.trim().length < 3) {
      toast.error('Please enter a reason (at least 3 characters)');
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.post('/chat/moderation/block', {
        courseId: target.courseId,
        studentId: target.studentId,
        reason: reason.trim(),
      });
      toast.success(
        `${target.studentName} has been blocked from ${target.courseTitle} chat`
      );
      setReason('');
      onBlocked();
      onClose();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to block student'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(target)}
      onClose={onClose}
      title="Block Student from Course Chat"
      maxWidth="max-w-md"
    >
      {target && (
        <form onSubmit={handleConfirm} className="space-y-4">
          <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-[#F8FAFC] space-y-1">
            <p className="font-semibold text-[#F43F5E]">
              Confirm Block: {target.studentName}
            </p>
            <p className="text-[var(--nx-text-secondary)]">
              This will prevent {target.studentName} from sending, editing, or
              reacting to messages in <strong className="text-[var(--nx-text-primary)]">{target.courseTitle}</strong>.
              Their access to other courses and LMS features will remain
              unaffected.
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
              Reason for Blocking *
            </label>
            <textarea
              rows={3}
              required
              minLength={3}
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Repeated abusive language after warning..."
              className="w-full px-3.5 py-2.5 nx-input text-sm"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 min-h-10 text-sm font-medium text-[var(--nx-text-primary)] bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || reason.trim().length < 3}
              className="px-4 min-h-10 text-sm font-semibold text-white bg-[#F43F5E] hover:bg-rose-600 rounded-xl inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <Ban className="w-4 h-4" />
              {submitting ? 'Blocking...' : 'Block from Chat'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
