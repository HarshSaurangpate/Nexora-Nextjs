'use client';

import { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { CheckSquare, ExternalLink } from 'lucide-react';
import { apiClient, extractErrorMessage, getFileUrl } from '@/lib/api/client';
import { AssignmentSubmission } from '@/types';
import Loader from '@/components/common/Loader';
import EmptyState from '@/components/common/EmptyState';

export default function StudentSubmissionsPage() {
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchSubmissions = async () => {
      try {
        const res = await apiClient.get<AssignmentSubmission[]>(
          '/assignments/submissions'
        );
        if (res.success) setSubmissions(res.data || []);
      } catch (err) {
        toast.error(
          extractErrorMessage(err, 'Failed to load submission history')
        );
      } finally {
        setLoading(false);
      }
    };
    fetchSubmissions();
  }, []);

  if (loading) return <Loader text="Loading submission history..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Submission History
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          View your submitted assignments, grades, and instructor feedback
        </p>
      </div>

      {submissions.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No submissions yet"
          description="Assignments you submit will appear here along with evaluation results."
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 uppercase">
                  <th className="py-3.5 px-4">Assignment</th>
                  <th className="py-3.5 px-4">Course</th>
                  <th className="py-3.5 px-4">Submitted At</th>
                  <th className="py-3.5 px-4">File</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Marks</th>
                  <th className="py-3.5 px-4">Teacher Feedback</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {submissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/60">
                    <td className="py-3.5 px-4 font-medium text-slate-900">
                      {sub.assignment_title}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {sub.course_title}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500">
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
                          View <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <span className="text-xs text-slate-400">Text</span>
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
                        {sub.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-800">
                      {sub.marks !== null && sub.marks !== undefined
                        ? `${sub.marks} / ${sub.max_marks}`
                        : `— / ${sub.max_marks}`}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs">
                      {sub.feedback || (
                        <span className="text-slate-400">No feedback yet</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
