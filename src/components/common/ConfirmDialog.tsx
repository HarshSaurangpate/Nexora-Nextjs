'use client';

import { AlertTriangle } from 'lucide-react';
import Modal from './Modal';

export default function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed?',
  confirmText = 'Confirm',
  confirmVariant = 'danger',
  loading = false,
}: {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title?: string;
  message?: string;
  confirmText?: string;
  confirmVariant?: 'danger' | 'primary';
  loading?: boolean;
}) {
  const btnClass =
    confirmVariant === 'danger'
      ? 'bg-[#F43F5E] hover:bg-rose-600 text-white'
      : 'bg-[#8B5CF6] hover:bg-[#7C3AED] text-white';

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} maxWidth="max-w-md">
      <div className="flex items-start gap-4">
        <div className="p-2.5 rounded-full bg-rose-500/15 text-[#F43F5E] border border-rose-500/25 shrink-0">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div className="text-sm text-[var(--nx-text-secondary)] leading-relaxed">
          {message}
        </div>
      </div>
      <div className="flex justify-end gap-3 mt-6">
        <button
          type="button"
          onClick={onClose}
          disabled={loading}
          className="px-4 min-h-10 text-sm font-medium text-[var(--nx-text-primary)] bg-[var(--nx-elevated)] hover:border-[#8B5CF6]/50 border border-[var(--nx-border)] rounded-xl transition-colors"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading}
          className={`px-4 min-h-10 text-sm font-semibold rounded-xl transition-colors disabled:opacity-50 ${btnClass}`}
        >
          {loading ? 'Processing...' : confirmText}
        </button>
      </div>
    </Modal>
  );
}
