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
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 space-y-1">
            <p className="font-semibold">
              Confirm Block: {target.studentName}
            </p>
            <p className="text-red-800">
              This will prevent {target.studentName} from sending, editing, or
              reacting to messages in <strong>{target.courseTitle}</strong>.
              Their access to other courses and LMS features will remain
              unaffected.
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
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
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || reason.trim().length < 3}
              className="px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl inline-flex items-center gap-1.5 disabled:opacity-60"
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
