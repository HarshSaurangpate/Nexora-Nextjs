'use client';

import React, { Suspense, useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { toast } from 'react-toastify';
import { CheckSquare, ExternalLink, Award } from 'lucide-react';
import { apiClient, extractErrorMessage, getFileUrl } from '@/lib/api/client';
import { useAuth } from '@/contexts/AuthContext';
import { Assignment, AssignmentSubmission, Course } from '@/types';
import Loader from '@/components/common/Loader';
import Modal from '@/components/common/Modal';
import EmptyState from '@/components/common/EmptyState';

function TeacherSubmissionsContent() {
  const { selectedCourse } = useAuth();
  const searchParams = useSearchParams();
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({
    course_id: selectedCourse?.id ? String(selectedCourse.id) : '',
    assignment_id: searchParams.get('assignment_id') || '',
    status: '',
  });

  const [evalTarget, setEvalTarget] = useState<AssignmentSubmission | null>(
    null
  );
  const [evalForm, setEvalForm] = useState({ marks: '', feedback: '' });
  const [evaluating, setEvaluating] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [cRes, aRes] = await Promise.all([
          apiClient.get<Course[]>('/courses'),
          apiClient.get<Assignment[]>('/assignments'),
        ]);
        if (cRes.success) setCourses(cRes.data || []);
        if (aRes.success) setAssignments(aRes.data || []);
      } catch {
        // ignore
      }
    })();
  }, []);

  const loadSubmissions = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.course_id) params.append('course_id', filters.course_id);
      if (filters.assignment_id) {
        params.append('assignment_id', filters.assignment_id);
      }
      if (filters.status) params.append('status', filters.status);
      const res = await apiClient.get<AssignmentSubmission[]>(
        `/assignments/submissions/all?${params.toString()}`
      );
      if (res.success) setSubmissions(res.data || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load submissions'));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const params = new URLSearchParams();
        if (filters.course_id) params.append('course_id', filters.course_id);
        if (filters.assignment_id) {
          params.append('assignment_id', filters.assignment_id);
        }
        if (filters.status) params.append('status', filters.status);
        const res = await apiClient.get<AssignmentSubmission[]>(
          `/assignments/submissions/all?${params.toString()}`
        );
        if (active && res.success) setSubmissions(res.data || []);
      } catch (err) {
        if (active) {
          toast.error(extractErrorMessage(err, 'Failed to load submissions'));
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [filters]);

  const openEvaluate = (sub: AssignmentSubmission) => {
    setEvalTarget(sub);
    setEvalForm({
      marks:
        sub.marks !== null && sub.marks !== undefined ? String(sub.marks) : '',
      feedback: sub.feedback || '',
    });
  };

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evalTarget) return;
    setEvaluating(true);
    try {
      await apiClient.patch(`/assignments/submissions/${evalTarget.id}/evaluate`, {
        marks: parseInt(evalForm.marks, 10),
        feedback: evalForm.feedback.trim(),
      });
      toast.success('Submission evaluated');
      setEvalTarget(null);
      loadSubmissions();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to evaluate submission'));
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Student Submissions
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Review submitted assignments, assign grades, and provide feedback
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-wrap gap-3">
        <select
          value={filters.course_id}
          onChange={(e) =>
            setFilters({
              ...filters,
              course_id: e.target.value,
              assignment_id: '',
            })
          }
          className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
        >
          <option value="">All Courses</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.course_code} — {c.title}
            </option>
          ))}
        </select>

        <select
          value={filters.assignment_id}
          onChange={(e) =>
            setFilters({ ...filters, assignment_id: e.target.value })
          }
          className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
        >
          <option value="">All Assignments</option>
          {assignments
            .filter(
              (a) =>
                !filters.course_id ||
                String(a.course_id) === String(filters.course_id)
            )
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
        </select>

        <select
          value={filters.status}
          onChange={(e) => setFilters({ ...filters, status: e.target.value })}
          className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
        >
          <option value="">All Statuses</option>
          <option value="submitted">Pending Evaluation</option>
          <option value="evaluated">Evaluated</option>
        </select>
      </div>

      {loading ? (
        <Loader text="Loading submissions..." />
      ) : submissions.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No submissions found"
          description="No student submissions match the selected filters."
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 uppercase">
                  <th className="py-3.5 px-4">Student</th>
                  <th className="py-3.5 px-4">Assignment</th>
                  <th className="py-3.5 px-4">Submitted</th>
                  <th className="py-3.5 px-4">Work</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Score</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {submissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/60">
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-slate-900">
                        {sub.student_name}
                      </p>
                      <p className="text-xs text-slate-400">
                        {sub.student_email}
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-slate-800">
                        {sub.assignment_title}
                      </p>
                      <p className="text-xs text-slate-400">
                        {sub.course_title}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 text-xs">
                      {new Date(sub.submitted_at).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4">
                      {sub.file_url ? (
                        <a
                          href={getFileUrl(sub.file_url) || '#'}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-indigo-600 hover:underline text-xs font-medium"
                        >
                          View File <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <span className="text-xs text-slate-500">
                          Text only
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${
                          sub.status === 'evaluated'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {sub.status === 'submitted' ? 'Pending' : 'Evaluated'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-800">
                      {sub.marks !== null && sub.marks !== undefined
                        ? `${sub.marks} / ${sub.max_marks}`
                        : `— / ${sub.max_marks}`}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openEvaluate(sub)}
                        className="px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Award className="w-3.5 h-3.5" />
                        {sub.status === 'evaluated'
                          ? 'Update Grade'
                          : 'Evaluate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        isOpen={Boolean(evalTarget)}
        onClose={() => setEvalTarget(null)}
        title={`Evaluate: ${evalTarget?.student_name || ''}`}
      >
        {evalTarget && (
          <form onSubmit={handleEvaluate} className="space-y-4">
            <div className="bg-slate-50 rounded-xl p-3.5 text-sm space-y-2">
              <p className="font-semibold text-slate-800">
                {evalTarget.assignment_title}
              </p>
              {evalTarget.submission_text && (
                <p className="text-slate-600 whitespace-pre-wrap text-xs bg-white p-3 rounded-lg border border-slate-200">
                  {evalTarget.submission_text}
                </p>
              )}
              {evalTarget.file_url && (
                <a
                  href={getFileUrl(evalTarget.file_url) || '#'}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:underline"
                >
                  Open Submitted File <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Marks (Max: {evalTarget.max_marks}) *
              </label>
              <input
                type="number"
                min="0"
                max={evalTarget.max_marks}
                required
                value={evalForm.marks}
                onChange={(e) =>
                  setEvalForm({ ...evalForm, marks: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Feedback
              </label>
              <textarea
                rows={3}
                value={evalForm.feedback}
                onChange={(e) =>
                  setEvalForm({ ...evalForm, feedback: e.target.value })
                }
                placeholder="Write constructive feedback for the student..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEvalTarget(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={evaluating}
                className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-60"
              >
                {evaluating ? 'Saving...' : 'Save Evaluation'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export default function TeacherSubmissionsPage() {
  return (
    <Suspense fallback={<Loader text="Loading submissions..." />}>
      <TeacherSubmissionsContent />
    </Suspense>
  );
}
