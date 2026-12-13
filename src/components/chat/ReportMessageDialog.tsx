'use client';

import React, { useState } from 'react';
import { toast } from 'react-toastify';
import { Flag } from 'lucide-react';
import Modal from '@/components/common/Modal';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import { ChatMessageItem, ChatReportReason } from '@/types';

const REASONS: Array<{ value: ChatReportReason; label: string }> = [
  { value: 'abusive_language', label: 'Abusive language' },
  { value: 'harassment', label: 'Harassment' },
  { value: 'spam', label: 'Spam' },
  { value: 'inappropriate_content', label: 'Inappropriate content' },
  { value: 'misinformation', label: 'Misinformation' },
  { value: 'other', label: 'Other' },
];

export default function ReportMessageDialog({
  message,
  onClose,
}: {
  message: ChatMessageItem | null;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<ChatReportReason>('abusive_language');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message) return;
    setSubmitting(true);
    try {
      await apiClient.post(`/chat/messages/${message.id}/report`, {
        reason,
        description: description.trim() || null,
      });
      toast.success('Report submitted to the course instructor');
      setDescription('');
      onClose();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to report message'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(message)}
      onClose={onClose}
      title="Report Inappropriate Message"
      maxWidth="max-w-md"
    >
      {message && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="p-3 rounded-xl bg-[var(--nx-bg-secondary)] border border-[var(--nx-border)] text-xs text-[var(--nx-text-secondary)]">
            <p className="font-semibold text-[var(--nx-text-primary)] mb-1">
              Message by {message.sender_name}:
            </p>
            <p className="line-clamp-3 break-words">{message.content}</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
              Reason *
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as ChatReportReason)}
              className="w-full px-3.5 py-2.5 nx-input text-sm"
            >
              {REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
              Additional Details (optional)
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain why this message violates course guidelines..."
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
              disabled={submitting}
              className="px-4 min-h-10 text-sm font-semibold text-white bg-[#F43F5E] hover:bg-rose-600 rounded-xl inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <Flag className="w-4 h-4" />
              {submitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
