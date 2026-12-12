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
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
            <p className="font-semibold text-slate-800 mb-1">
              Message by {message.sender_name}:
            </p>
            <p className="line-clamp-3 break-words">{message.content}</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Reason *
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as ChatReportReason)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
            >
              {REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Additional Details (optional)
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain why this message violates course guidelines..."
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
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl inline-flex items-center gap-1.5 disabled:opacity-60"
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
