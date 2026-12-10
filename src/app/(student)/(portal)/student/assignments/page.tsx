'use client';

import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import {
  FileText,
  Calendar,
  Upload,
  CheckCircle2,
  Paperclip,
  Lock,
} from 'lucide-react';
import { apiClient, extractErrorMessage, getFileUrl } from '@/lib/api/client';
import { Assignment } from '@/types';
import Loader from '@/components/common/Loader';
import Modal from '@/components/common/Modal';
import EmptyState from '@/components/common/EmptyState';

export default function StudentAssignmentsPage() {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);

  const [submitTarget, setSubmitTarget] = useState<Assignment | null>(null);
  const [submissionText, setSubmissionText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchAssignments = async () => {
    try {
      const res = await apiClient.get<Assignment[]>('/assignments');
      if (res.success) setAssignments(res.data || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load assignments'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<Assignment[]>('/assignments');
        if (active && res.success) setAssignments(res.data || []);
      } catch (err) {
        if (active) {
          toast.error(extractErrorMessage(err, 'Failed to load assignments'));
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const openSubmit = (a: Assignment) => {
    setSubmitTarget(a);
    setSubmissionText('');
    setFile(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitTarget) return;
    if (!file && !submissionText.trim()) {
      toast.error('Please attach a file or enter submission notes');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      if (file) fd.append('file', file);
      if (submissionText.trim()) {
        fd.append('submission_text', submissionText.trim());
      }
      await apiClient.post(`/assignments/${submitTarget.id}/submit`, fd);
      toast.success('Assignment submitted successfully!');
      setSubmitTarget(null);
      fetchAssignments();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to submit assignment'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <Loader text="Loading assignments..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Assignments</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          View instructions, track due dates, and submit your work
        </p>
      </div>

      {assignments.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No assignments yet"
          description="Assignments from your enrolled courses will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {assignments.map((a) => {
            const isSubmitted = Boolean(a.submission_id);
            const pastDue = a.due_date && new Date() > new Date(a.due_date);
            const locked =
              Boolean(pastDue) && !a.allow_late_submission && !isSubmitted;

            return (
              <div
                key={a.id}
                className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold">
                      {a.course_title}
                    </span>
                    {isSubmitted ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-medium capitalize">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {a.submission_status}
                        {a.marks !== null &&
                          a.marks !== undefined &&
                          ` (${a.marks}/${a.max_marks})`}
                      </span>
                    ) : locked ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 text-xs font-medium">
                        <Lock className="w-3 h-3" /> Closed
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 text-xs font-medium">
                        Pending
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-semibold text-slate-900">
                    {a.title}
                  </h3>
                  {a.description && (
                    <p className="text-sm text-slate-600 mt-1.5">
                      {a.description}
                    </p>
                  )}
                  {a.instructions && (
                    <div className="mt-3 p-3 rounded-xl bg-slate-50 border border-slate-200/60 text-xs text-slate-600 whitespace-pre-wrap">
                      <span className="font-semibold text-slate-700 block mb-1">
                        Instructions:
                      </span>
                      {a.instructions}
                    </div>
                  )}

                  {a.attachment_url && (
                    <a
                      href={getFileUrl(a.attachment_url) || '#'}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:underline mt-3"
                    >
                      <Paperclip className="w-3.5 h-3.5" />
                      Download Attachment
                    </a>
                  )}
                </div>

                <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-100 text-xs">
                  <div className="text-slate-500 space-x-3">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {a.due_date
                        ? new Date(a.due_date).toLocaleString()
                        : 'No deadline'}
                    </span>
                    <span>Max: {a.max_marks} pts</span>
                  </div>

                  {!isSubmitted && !locked && (
                    <button
                      type="button"
                      onClick={() => openSubmit(a)}
                      className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold inline-flex items-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Submit
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={Boolean(submitTarget)}
        onClose={() => setSubmitTarget(null)}
        title={`Submit: ${submitTarget?.title || ''}`}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Upload Assignment File
            </label>
            <input
              type="file"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="w-full text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Submission Notes / Text Response
            </label>
            <textarea
              rows={4}
              value={submissionText}
              onChange={(e) => setSubmissionText(e.target.value)}
              placeholder="Write your notes, links, or text answer here..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setSubmitTarget(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit Assignment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
