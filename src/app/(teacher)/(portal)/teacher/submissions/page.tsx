'use client';

import React, { Suspense, useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { toast } from 'react-toastify';
import {
  CheckSquare,
  Award,
  Download,
  Search,
  History,
  UserCheck,
  Clock,
  FileText,
  RotateCcw,
} from 'lucide-react';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import { useAuth } from '@/contexts/AuthContext';
import {
  Assignment,
  AssignmentSubmission,
  Course,
  EvaluationStatus,
  SubjectAssignmentSummary,
} from '@/types';
import Loader from '@/components/common/Loader';
import Modal from '@/components/common/Modal';
import EmptyState from '@/components/common/EmptyState';
import {
  SubmissionStatusBadge,
  formatFileSize,
} from '@/components/assignments/AssignmentBadges';

interface RosterEntry {
  student_id: number;
  student_name: string;
  student_email: string;
  enrolled_at: string;
  submission: AssignmentSubmission | null;
}

interface RosterResponse {
  assignment: Assignment;
  stats: {
    total_students: number;
    submitted_count: number;
    not_submitted_count: number;
    pending_evaluation_count: number;
    evaluated_count: number;
    incomplete_count: number;
    late_count: number;
  };
  roster: RosterEntry[];
}

type RosterFilterKey =
  | 'all'
  | 'submitted'
  | 'not_submitted'
  | 'pending_evaluation'
  | 'evaluated'
  | 'incomplete'
  | 'late';

function TeacherSubmissionsContent() {
  const { selectedCourse } = useAuth();
  const searchParams = useSearchParams();

  const [courses, setCourses] = useState<Course[]>([]);
  const [subjects, setSubjects] = useState<SubjectAssignmentSummary[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);

  const [filters, setFilters] = useState({
    course_id:
      searchParams.get('course_id') ||
      (selectedCourse?.id ? String(selectedCourse.id) : ''),
    module_id: searchParams.get('module_id') || '',
    assignment_id: searchParams.get('assignment_id') || '',
  });
  const manualCourseSelect = useRef(Boolean(searchParams.get('course_id')));
  const [rosterFilter, setRosterFilter] = useState<RosterFilterKey>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [rosterData, setRosterData] = useState<RosterResponse | null>(null);
  const [allSubmissions, setAllSubmissions] = useState<AssignmentSubmission[]>(
    []
  );
  const [loading, setLoading] = useState(true);

  const [reviewTarget, setReviewTarget] = useState<AssignmentSubmission | null>(
    null
  );
  const [loadingReview, setLoadingReview] = useState(false);
  const [evalForm, setEvalForm] = useState<{
    evaluation_status: EvaluationStatus;
    marks: string;
    feedback: string;
    incomplete_reason: string;
    allow_resubmit: boolean;
  }>({
    evaluation_status: 'evaluated',
    marks: '',
    feedback: '',
    incomplete_reason: '',
    allow_resubmit: false,
  });
  const [savingEval, setSavingEval] = useState(false);

  // Load courses + all teacher assignments once
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [cRes, aRes] = await Promise.all([
          apiClient.get<Course[]>('/courses'),
          apiClient.get<Assignment[]>('/assignments'),
        ]);
        if (!active) return;
        const cList = cRes.data || [];
        setCourses(cList);
        if (aRes.success) setAssignments(aRes.data || []);
        if (cList.length > 0 && !manualCourseSelect.current) {
          if (selectedCourse?.id) {
            setFilters((prev) => ({
              ...prev,
              course_id: String(selectedCourse.id),
            }));
          } else {
            setFilters((prev) => ({
              ...prev,
              course_id: prev.course_id || String(cList[0].id),
            }));
          }
        }
      } catch {
        // ignore initial fetch error
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedCourse?.id]);

  // Load course subjects when course changes
  useEffect(() => {
    if (!filters.course_id) return;
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<{
          course: Course;
          subjects: SubjectAssignmentSummary[];
        }>(`/courses/${filters.course_id}/subjects`);
        if (active && res.success && res.data) {
          setSubjects(res.data.subjects || []);
        }
      } catch {
        if (active) setSubjects([]);
      }
    })();
    return () => {
      active = false;
    };
  }, [filters.course_id]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (filters.assignment_id) {
        const res = await apiClient.get<RosterResponse>(
          `/teacher/assignments/${filters.assignment_id}/submissions`
        );
        if (res.success && res.data) {
          setRosterData(res.data);
        }
      } else {
        setRosterData(null);
        const params = new URLSearchParams();
        if (filters.course_id) params.append('course_id', filters.course_id);
        if (filters.module_id) params.append('module_id', filters.module_id);
        const res = await apiClient.get<AssignmentSubmission[]>(
          `/assignments/submissions/all?${params.toString()}`
        );
        if (res.success) setAllSubmissions(res.data || []);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load submissions'));
    } finally {
      setLoading(false);
    }
  }, [filters.assignment_id, filters.course_id, filters.module_id]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (filters.assignment_id) {
          const res = await apiClient.get<RosterResponse>(
            `/teacher/assignments/${filters.assignment_id}/submissions`
          );
          if (active && res.success && res.data) {
            setRosterData(res.data);
          }
        } else {
          const params = new URLSearchParams();
          if (filters.course_id) params.append('course_id', filters.course_id);
          if (filters.module_id) params.append('module_id', filters.module_id);
          const res = await apiClient.get<AssignmentSubmission[]>(
            `/assignments/submissions/all?${params.toString()}`
          );
          if (active && res.success) {
            setRosterData(null);
            setAllSubmissions(res.data || []);
          }
        }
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
  }, [filters.assignment_id, filters.course_id, filters.module_id]);

  const openReviewModal = async (submissionId: number) => {
    setLoadingReview(true);
    try {
      const res = await apiClient.get<AssignmentSubmission>(
        `/teacher/submissions/${submissionId}`
      );
      if (res.success && res.data) {
        const sub = res.data;
        setReviewTarget(sub);
        const defaultStatus: EvaluationStatus =
          sub.status === 'incomplete' || sub.status === 'needs_resubmission'
            ? sub.status
            : 'evaluated';
        setEvalForm({
          evaluation_status: defaultStatus,
          marks:
            sub.marks !== null && sub.marks !== undefined
              ? String(sub.marks)
              : '',
          feedback: sub.feedback || '',
          incomplete_reason: sub.incomplete_reason || '',
          allow_resubmit: Boolean(sub.allow_resubmit),
        });
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load submission review'));
    } finally {
      setLoadingReview(false);
    }
  };

  const handleEvaluateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;

    const maxMarks = reviewTarget.max_marks ?? 100;
    const numericMarks =
      evalForm.marks.trim() === '' ? null : Number(evalForm.marks);

    if (evalForm.evaluation_status === 'evaluated') {
      if (numericMarks === null || Number.isNaN(numericMarks)) {
        toast.error('Please enter obtained marks');
        return;
      }
      if (numericMarks < 0 || numericMarks > maxMarks) {
        toast.error(`Marks must be between 0 and ${maxMarks}`);
        return;
      }
    } else if (
      !evalForm.incomplete_reason.trim() &&
      !evalForm.feedback.trim()
    ) {
      toast.error(
        'Please specify the reason or feedback explaining what needs completion'
      );
      return;
    }

    setSavingEval(true);
    try {
      await apiClient.post(
        `/teacher/submissions/${reviewTarget.id}/evaluate`,
        {
          evaluation_status: evalForm.evaluation_status,
          marks: numericMarks,
          feedback: evalForm.feedback.trim() || null,
          incomplete_reason: evalForm.incomplete_reason.trim() || null,
          allow_resubmit: evalForm.allow_resubmit,
        }
      );
      toast.success('Evaluation saved and student notified');
      setReviewTarget(null);
      await loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save evaluation'));
    } finally {
      setSavingEval(false);
    }
  };

  const handleReopenForResubmission = async () => {
    if (!reviewTarget) return;
    const reason =
      evalForm.incomplete_reason.trim() ||
      evalForm.feedback.trim() ||
      'Teacher reopened submission for improvement';
    setSavingEval(true);
    try {
      await apiClient.post(
        `/teacher/submissions/${reviewTarget.id}/request-resubmission`,
        { reason }
      );
      toast.success('Resubmission enabled for student');
      setReviewTarget(null);
      await loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to enable resubmission'));
    } finally {
      setSavingEval(false);
    }
  };

  const assignmentsForDropdown = assignments.filter((a) => {
    if (filters.course_id && String(a.course_id) !== filters.course_id) {
      return false;
    }
    if (filters.module_id && String(a.module_id || '') !== filters.module_id) {
      return false;
    }
    return true;
  });

  const q = searchQuery.trim().toLowerCase();

  const filteredRoster = (rosterData?.roster || []).filter((entry) => {
    if (
      q &&
      !entry.student_name.toLowerCase().includes(q) &&
      !entry.student_email.toLowerCase().includes(q)
    ) {
      return false;
    }
    const sub = entry.submission;
    switch (rosterFilter) {
      case 'submitted':
        return sub !== null;
      case 'not_submitted':
        return sub === null;
      case 'pending_evaluation':
        return (
          sub !== null &&
          (sub.status === 'submitted' || sub.status === 'under_evaluation')
        );
      case 'evaluated':
        return sub !== null && sub.status === 'evaluated';
      case 'incomplete':
        return (
          sub !== null &&
          (sub.status === 'incomplete' || sub.status === 'needs_resubmission')
        );
      case 'late':
        return sub !== null && Boolean(sub.is_late);
      default:
        return true;
    }
  });

  const filteredAllSubmissions = allSubmissions.filter((sub) => {
    if (
      q &&
      !(sub.student_name || '').toLowerCase().includes(q) &&
      !(sub.student_email || '').toLowerCase().includes(q) &&
      !(sub.assignment_title || '').toLowerCase().includes(q)
    ) {
      return false;
    }
    switch (rosterFilter) {
      case 'pending_evaluation':
        return sub.status === 'submitted' || sub.status === 'under_evaluation';
      case 'evaluated':
        return sub.status === 'evaluated';
      case 'incomplete':
        return (
          sub.status === 'incomplete' || sub.status === 'needs_resubmission'
        );
      case 'late':
        return Boolean(sub.is_late);
      default:
        return true;
    }
  });

  return (
    <div className="space-y-6">
      <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-5">
        <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">
          Student Submissions & Evaluation
        </h1>
        <p className="text-sm text-[var(--nx-text-secondary)] mt-1">
          Select an assignment to inspect the complete enrolled student roster, download submissions, and record marks & feedback.
        </p>

        {/* Course -> Subject -> Assignment -> Search */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
          <select
            value={filters.course_id}
            onChange={(e) => {
              manualCourseSelect.current = true;
              const val = e.target.value;
              if (!val) setSubjects([]);
              setLoading(true);
              setFilters({
                course_id: val,
                module_id: '',
                assignment_id: '',
              });
            }}
            className="nx-input px-3.5 py-2.5 rounded-xl text-sm font-medium"
            aria-label="Filter by course"
          >
            <option value="">All Assigned Courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.course_code ? `${c.course_code} — ${c.title}` : c.title}
              </option>
            ))}
          </select>

          <select
            value={filters.module_id}
            onChange={(e) =>
              setFilters((prev) => ({
                ...prev,
                module_id: e.target.value,
                assignment_id: '',
              }))
            }
            className="nx-input px-3.5 py-2.5 rounded-xl text-sm font-medium"
            aria-label="Filter by subject"
          >
            <option value="">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                Module {s.module_number}: {s.title}
              </option>
            ))}
          </select>

          <select
            value={filters.assignment_id}
            onChange={(e) => {
              setRosterFilter('all');
              setFilters((prev) => ({
                ...prev,
                assignment_id: e.target.value,
              }));
            }}
            className="nx-input px-3.5 py-2.5 rounded-xl text-sm font-medium"
            aria-label="Filter by assignment"
          >
            <option value="">All Assignments (Submitted Only)</option>
            {assignmentsForDropdown.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student name or email..."
              className="nx-input w-full pl-9 pr-3 py-2.5 rounded-xl text-sm"
            />
          </div>
        </div>
      </div>

      {/* Roster Summary & Filter Tabs when assignment is selected */}
      {rosterData ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-3.5">
              <p className="text-xs text-[var(--nx-text-secondary)]">Enrolled Students</p>
              <p className="text-xl font-bold text-[var(--nx-text-primary)]">
                {rosterData.stats.total_students}
              </p>
            </div>
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-3.5">
              <p className="text-xs text-[var(--nx-text-secondary)]">Submitted</p>
              <p className="text-xl font-bold text-[#A78BFA]">
                {rosterData.stats.submitted_count}
              </p>
            </div>
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-3.5">
              <p className="text-xs text-[var(--nx-text-secondary)]">Not Submitted</p>
              <p className="text-xl font-bold text-[var(--nx-text-secondary)]">
                {rosterData.stats.not_submitted_count}
              </p>
            </div>
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-3.5">
              <p className="text-xs text-[var(--nx-text-secondary)]">Pending Review</p>
              <p className="text-xl font-bold text-[#F59E0B]">
                {rosterData.stats.pending_evaluation_count}
              </p>
            </div>
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-3.5">
              <p className="text-xs text-[var(--nx-text-secondary)]">Evaluated</p>
              <p className="text-xl font-bold text-[#10B981]">
                {rosterData.stats.evaluated_count}
              </p>
            </div>
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-3.5">
              <p className="text-xs text-[var(--nx-text-secondary)]">Incomplete / Late</p>
              <p className="text-xl font-bold text-[#F43F5E]">
                {rosterData.stats.incomplete_count} / {rosterData.stats.late_count}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-3.5">
            {(
              [
                ['all', `All Students (${rosterData.stats.total_students})`],
                ['submitted', `Submitted (${rosterData.stats.submitted_count})`],
                [
                  'not_submitted',
                  `Not Submitted (${rosterData.stats.not_submitted_count})`,
                ],
                [
                  'pending_evaluation',
                  `Pending Evaluation (${rosterData.stats.pending_evaluation_count})`,
                ],
                ['evaluated', `Evaluated (${rosterData.stats.evaluated_count})`],
                ['incomplete', `Incomplete (${rosterData.stats.incomplete_count})`],
                ['late', `Late (${rosterData.stats.late_count})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRosterFilter(key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  rosterFilter === key
                    ? 'bg-[#8B5CF6] text-white'
                    : 'bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {loading ? (
            <Loader text="Loading enrolled student roster..." />
          ) : filteredRoster.length === 0 ? (
            <EmptyState
              icon={UserCheck}
              title="No Matching Students"
              description="No enrolled students match the selected status or search query."
            />
          ) : (
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl overflow-hidden">
              <div className="md:hidden divide-y divide-[var(--nx-border)]">
                {filteredRoster.map((entry) => {
                  const sub = entry.submission;
                  return (
                    <div key={entry.student_id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-[var(--nx-text-primary)] truncate">
                            {entry.student_name}
                          </p>
                          <p className="text-xs text-[var(--nx-text-secondary)] truncate">
                            ID #{entry.student_id} • {entry.student_email}
                          </p>
                        </div>
                        <SubmissionStatusBadge
                          status={sub ? sub.status : 'not_submitted'}
                          isLate={sub?.is_late}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--nx-text-secondary)]">
                        {sub ? (
                          <span>
                            v{sub.current_version ?? 1} •{' '}
                            {sub.original_filename || 'Text Notes'}
                          </span>
                        ) : (
                          <span>Not Submitted</span>
                        )}
                        {sub &&
                          sub.marks !== null &&
                          sub.marks !== undefined && (
                            <span className="inline-flex items-center gap-1 font-bold text-[#10B981]">
                              <Award className="w-3.5 h-3.5" />
                              {sub.marks}/{rosterData.assignment.max_marks}
                            </span>
                          )}
                      </div>

                      {sub && (
                        <div className="flex items-center gap-2 pt-1">
                          {sub.file_url && (
                            <a
                              href={`/api/teacher/submissions/${sub.id}/download`}
                              className="min-h-10 inline-flex items-center justify-center gap-1 px-3 bg-[var(--nx-elevated)] border border-[var(--nx-border)] hover:border-[#8B5CF6]/40 text-[var(--nx-text-primary)] text-xs font-semibold rounded-xl"
                            >
                              <Download className="w-3.5 h-3.5" /> File
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openReviewModal(sub.id)}
                            className="flex-1 min-h-10 px-3.5 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold rounded-xl transition-colors"
                          >
                            Review Submission
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[var(--nx-elevated)] border-b border-[var(--nx-border)] text-xs font-semibold text-[var(--nx-text-secondary)] uppercase tracking-wider">
                      <th className="py-3.5 px-4">Student</th>
                      <th className="py-3.5 px-4">Submission</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Marks</th>
                      <th className="py-3.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--nx-border)] text-sm">
                    {filteredRoster.map((entry) => {
                      const sub = entry.submission;
                      return (
                        <tr key={entry.student_id} className="hover:bg-[var(--nx-elevated)]/60">
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-[var(--nx-text-primary)]">
                              {entry.student_name}
                            </p>
                            <p className="text-xs text-[var(--nx-text-secondary)]">
                              ID #{entry.student_id} • {entry.student_email}
                            </p>
                          </td>
                          <td className="py-3.5 px-4">
                            {sub ? (
                              <div>
                                <p className="text-xs font-semibold text-[var(--nx-text-primary)]">
                                  v{sub.current_version ?? 1} •{' '}
                                  {sub.original_filename || 'Text Notes'}
                                </p>
                                <p className="text-xs text-[var(--nx-text-secondary)]">
                                  {new Date(sub.submitted_at).toLocaleString()}
                                </p>
                              </div>
                            ) : (
                              <span className="text-xs text-[var(--nx-text-secondary)]">
                                Not Submitted
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <SubmissionStatusBadge
                              status={sub ? sub.status : 'not_submitted'}
                              isLate={sub?.is_late}
                            />
                          </td>
                          <td className="py-3.5 px-4">
                            {sub &&
                            sub.marks !== null &&
                            sub.marks !== undefined ? (
                              <span className="inline-flex items-center gap-1 font-bold text-[#10B981]">
                                <Award className="w-3.5 h-3.5" />
                                {sub.marks}/{rosterData.assignment.max_marks}
                              </span>
                            ) : (
                              <span className="text-[var(--nx-text-secondary)]">—</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            {sub ? (
                              <div className="inline-flex items-center gap-2 justify-end">
                                {sub.file_url && (
                                  <a
                                    href={`/api/teacher/submissions/${sub.id}/download`}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[var(--nx-elevated)] border border-[var(--nx-border)] hover:border-[#8B5CF6]/40 text-[var(--nx-text-primary)] text-xs font-semibold rounded-xl"
                                    title="Download student file"
                                  >
                                    <Download className="w-3.5 h-3.5" /> File
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openReviewModal(sub.id)}
                                  className="px-3.5 py-1.5 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold rounded-xl transition-colors"
                                >
                                  Review
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-[var(--nx-text-secondary)]">
                                Awaiting student
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Cross-assignment queue when no single assignment is picked */
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-3.5">
              <p className="text-xs text-[var(--nx-text-secondary)]">Total Submissions</p>
              <p className="text-xl font-bold text-[var(--nx-text-primary)]">
                {allSubmissions.length}
              </p>
            </div>
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-3.5">
              <p className="text-xs text-[var(--nx-text-secondary)]">Students Submitted</p>
              <p className="text-xl font-bold text-[#A78BFA]">
                {new Set(allSubmissions.map((s) => s.student_id)).size}
              </p>
            </div>
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-3.5">
              <p className="text-xs text-[var(--nx-text-secondary)]">Pending Review</p>
              <p className="text-xl font-bold text-[#F59E0B]">
                {
                  allSubmissions.filter(
                    (s) =>
                      s.status === 'submitted' ||
                      s.status === 'under_evaluation'
                  ).length
                }
              </p>
            </div>
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-3.5">
              <p className="text-xs text-[var(--nx-text-secondary)]">Evaluated</p>
              <p className="text-xl font-bold text-[#10B981]">
                {
                  allSubmissions.filter((s) => s.status === 'evaluated')
                    .length
                }
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-3.5">
            {(
              [
                ['all', 'All Submissions'],
                ['pending_evaluation', 'Pending Evaluation'],
                ['evaluated', 'Evaluated'],
                ['incomplete', 'Incomplete / Needs Resubmit'],
                ['late', 'Late Submissions'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRosterFilter(key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  rosterFilter === key
                    ? 'bg-[#8B5CF6] text-white'
                    : 'bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {loading ? (
            <Loader text="Loading submissions..." />
          ) : filteredAllSubmissions.length === 0 ? (
            <EmptyState
              icon={CheckSquare}
              title="No Submissions Found"
              description="Student submissions matching your filters will appear here. Pick a specific assignment above to view the full enrolled student roster."
            />
          ) : (
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl overflow-hidden">
              <div className="md:hidden divide-y divide-[var(--nx-border)]">
                {filteredAllSubmissions.map((s) => (
                  <div key={s.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[var(--nx-text-primary)] truncate">
                          {s.student_name}
                        </p>
                        <p className="text-xs text-[var(--nx-text-secondary)] truncate">
                          ID #{s.student_id} • {s.student_email}
                        </p>
                      </div>
                      <SubmissionStatusBadge
                        status={s.status}
                        isLate={s.is_late}
                      />
                    </div>

                    <div className="text-xs">
                      <p className="font-semibold text-[var(--nx-text-primary)]">
                        {s.assignment_title}
                      </p>
                      <p className="text-[var(--nx-text-secondary)]">
                        {s.subject_name ? `${s.subject_name} • ` : ''}
                        {s.course_code ? `${s.course_code} — ` : ''}
                        {s.course_title}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--nx-text-secondary)]">
                      <span>
                        v{s.current_version ?? 1} •{' '}
                        {s.original_filename || 'Text Notes'}
                        {s.file_size ? ` (${formatFileSize(s.file_size)})` : ''}
                      </span>
                      {s.marks !== null && s.marks !== undefined && (
                        <span className="inline-flex items-center gap-1 font-bold text-[#10B981]">
                          <Award className="w-3.5 h-3.5" />
                          {s.marks}/{s.max_marks ?? 100}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      {s.file_url && (
                        <a
                          href={`/api/teacher/submissions/${s.id}/download`}
                          className="min-h-10 inline-flex items-center justify-center gap-1 px-3 bg-[var(--nx-elevated)] border border-[var(--nx-border)] hover:border-[#8B5CF6]/40 text-[var(--nx-text-primary)] text-xs font-semibold rounded-xl"
                        >
                          <Download className="w-3.5 h-3.5" /> File
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => openReviewModal(s.id)}
                        className="flex-1 min-h-10 px-3.5 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold rounded-xl transition-colors"
                      >
                        Review
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[var(--nx-elevated)] border-b border-[var(--nx-border)] text-xs font-semibold text-[var(--nx-text-secondary)] uppercase tracking-wider">
                      <th className="py-3.5 px-4">Student</th>
                      <th className="py-3.5 px-4">Assignment & Subject</th>
                      <th className="py-3.5 px-4">Uploaded Work</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Marks</th>
                      <th className="py-3.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--nx-border)] text-sm">
                    {filteredAllSubmissions.map((s) => (
                      <tr key={s.id} className="hover:bg-[var(--nx-elevated)]/60">
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-[var(--nx-text-primary)]">
                            {s.student_name}
                          </p>
                          <p className="text-xs text-[var(--nx-text-secondary)]">
                            ID #{s.student_id} • {s.student_email}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-medium text-[var(--nx-text-primary)]">
                            {s.assignment_title}
                          </p>
                          <p className="text-xs text-[var(--nx-text-secondary)]">
                            {s.subject_name
                              ? `${s.subject_name} • `
                              : ''}
                            {s.course_code ? `${s.course_code} — ` : ''}
                            {s.course_title}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[var(--nx-text-secondary)]">
                          <div className="font-semibold text-[var(--nx-text-primary)]">
                            v{s.current_version ?? 1} •{' '}
                            {s.original_filename || 'Text Notes'}
                            {s.file_size
                              ? ` (${formatFileSize(s.file_size)})`
                              : ''}
                          </div>
                          <div>
                            {new Date(s.submitted_at).toLocaleString()}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <SubmissionStatusBadge
                            status={s.status}
                            isLate={s.is_late}
                          />
                        </td>
                        <td className="py-3.5 px-4">
                          {s.marks !== null && s.marks !== undefined ? (
                            <span className="inline-flex items-center gap-1 font-bold text-[#10B981]">
                              <Award className="w-3.5 h-3.5" />
                              {s.marks}/{s.max_marks ?? 100}
                            </span>
                          ) : (
                            <span className="text-[var(--nx-text-secondary)]">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-2 justify-end">
                            {s.file_url && (
                              <a
                                href={`/api/teacher/submissions/${s.id}/download`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[var(--nx-elevated)] border border-[var(--nx-border)] hover:border-[#8B5CF6]/40 text-[var(--nx-text-primary)] text-xs font-semibold rounded-xl"
                                title="Download student file"
                              >
                                <Download className="w-3.5 h-3.5" /> File
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => openReviewModal(s.id)}
                              className="px-3.5 py-1.5 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold rounded-xl transition-colors"
                            >
                              Review
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Detailed Student Submission Review & Evaluation Modal */}
      <Modal
        isOpen={loadingReview || Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={
          reviewTarget
            ? `Review Submission — ${reviewTarget.student_name}`
            : 'Loading Submission...'
        }
      >
        {loadingReview ? (
          <Loader text="Loading student submission..." />
        ) : reviewTarget ? (
          <div className="space-y-4 max-h-[78vh] overflow-y-auto pr-1">
            {/* Student & Assignment Context */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-xs">
              <div>
                <p className="text-[var(--nx-text-secondary)] font-medium">Student</p>
                <p className="font-bold text-[var(--nx-text-primary)] text-sm">
                  {reviewTarget.student_name} (ID #{reviewTarget.student_id})
                </p>
                <p className="text-[var(--nx-text-secondary)]">{reviewTarget.student_email}</p>
              </div>
              <div>
                <p className="text-[var(--nx-text-secondary)] font-medium">Assignment</p>
                <p className="font-bold text-[var(--nx-text-primary)]">
                  {reviewTarget.assignment_title}
                </p>
                <p className="text-[var(--nx-text-secondary)]">
                  {reviewTarget.subject_name
                    ? `${reviewTarget.subject_name} • `
                    : ''}
                  {reviewTarget.course_code || reviewTarget.course_title}
                </p>
              </div>
              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--nx-border)]">
                <span className="inline-flex items-center gap-1.5 text-[var(--nx-text-secondary)]">
                  <Clock className="w-3.5 h-3.5 text-[#22D3EE]" />
                  Submitted{' '}
                  {new Date(reviewTarget.submitted_at).toLocaleString()} (v
                  {reviewTarget.current_version ?? 1})
                </span>
                <SubmissionStatusBadge
                  status={reviewTarget.status}
                  isLate={reviewTarget.is_late}
                />
              </div>
            </div>

            {/* Uploaded File Download */}
            {reviewTarget.file_url ? (
              <div className="flex items-center justify-between gap-3 px-4 py-3 bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 rounded-xl">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-[#A78BFA] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--nx-text-primary)] truncate">
                      {reviewTarget.original_filename || 'Submitted File'}
                    </p>
                    {reviewTarget.file_size && (
                      <p className="text-[11px] text-[#A78BFA]">
                        {formatFileSize(reviewTarget.file_size)}
                      </p>
                    )}
                  </div>
                </div>
                <a
                  href={`/api/teacher/submissions/${reviewTarget.id}/download`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold rounded-xl shrink-0 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" /> Download Submission
                </a>
              </div>
            ) : null}

            {/* Student Comments */}
            {reviewTarget.submission_text && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--nx-text-secondary)] mb-1">
                  Student Comments
                </h4>
                <div className="p-3 bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl text-sm text-[var(--nx-text-primary)] whitespace-pre-wrap">
                  {reviewTarget.submission_text}
                </div>
              </div>
            )}

            {/* Version History */}
            {reviewTarget.versions && reviewTarget.versions.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--nx-text-secondary)] flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" /> Submission Versions (
                  {reviewTarget.versions.length})
                </h4>
                <div className="space-y-1.5">
                  {reviewTarget.versions.map((ver) => (
                    <div
                      key={ver.id}
                      className="flex items-center justify-between px-3 py-2 bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl text-xs"
                    >
                      <div>
                        <span className="font-semibold text-[var(--nx-text-primary)]">
                          Version {ver.version_number}
                        </span>{' '}
                        <span className="text-[var(--nx-text-secondary)]">
                          • {new Date(ver.submitted_at).toLocaleString()}
                        </span>
                      </div>
                      {ver.file_url && (
                        <a
                          href={`/api/teacher/submissions/${reviewTarget.id}/download?version=${ver.version_number}`}
                          className="inline-flex items-center gap-1 text-[#22D3EE] font-semibold hover:underline"
                        >
                          <Download className="w-3 h-3" />{' '}
                          {ver.original_filename || `v${ver.version_number}`}
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Evaluation Form */}
            <form
              onSubmit={handleEvaluateSubmit}
              className="space-y-3 border-t border-[var(--nx-border)] pt-4"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-[var(--nx-text-primary)]">
                  Teacher Evaluation
                </h4>
                {reviewTarget.status === 'evaluated' && (
                  <button
                    type="button"
                    onClick={handleReopenForResubmission}
                    disabled={savingEval}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-[#F59E0B] border border-amber-500/30 text-xs font-semibold rounded-xl"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reopen Resubmission
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--nx-text-secondary)] mb-1">
                    Evaluation Status *
                  </label>
                  <select
                    value={evalForm.evaluation_status}
                    onChange={(e) => {
                      const nextStatus = e.target.value as EvaluationStatus;
                      setEvalForm((prev) => ({
                        ...prev,
                        evaluation_status: nextStatus,
                        allow_resubmit:
                          nextStatus === 'incomplete' ||
                          nextStatus === 'needs_resubmission'
                            ? true
                            : prev.allow_resubmit,
                      }));
                    }}
                    className="nx-input w-full px-3 py-2 rounded-xl text-sm"
                  >
                    <option value="evaluated">Evaluated (Final Grade)</option>
                    <option value="incomplete">
                      Incomplete (Needs Completion)
                    </option>
                    <option value="needs_resubmission">
                      Needs Resubmission
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--nx-text-secondary)] mb-1">
                    Obtained Marks (Max: {reviewTarget.max_marks ?? 100}){' '}
                    {evalForm.evaluation_status === 'evaluated' ? '*' : ''}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={reviewTarget.max_marks ?? 100}
                    required={evalForm.evaluation_status === 'evaluated'}
                    value={evalForm.marks}
                    onChange={(e) =>
                      setEvalForm({ ...evalForm, marks: e.target.value })
                    }
                    placeholder="e.g., 85"
                    className="nx-input w-full px-3 py-2 rounded-xl text-sm"
                  />
                </div>
              </div>

              {(evalForm.evaluation_status === 'incomplete' ||
                evalForm.evaluation_status === 'needs_resubmission') && (
                <div>
                  <label className="block text-xs font-semibold text-[#F59E0B] mb-1">
                    Reason / Missing Requirements *
                  </label>
                  <input
                    type="text"
                    value={evalForm.incomplete_reason}
                    onChange={(e) =>
                      setEvalForm({
                        ...evalForm,
                        incomplete_reason: e.target.value,
                      })
                    }
                    placeholder="e.g., Missing database connection module. Please complete and resubmit."
                    className="nx-input w-full px-3 py-2 rounded-xl border-amber-500/40 bg-amber-500/10 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[var(--nx-text-secondary)] mb-1">
                  Teacher Feedback
                </label>
                <textarea
                  rows={3}
                  value={evalForm.feedback}
                  onChange={(e) =>
                    setEvalForm({ ...evalForm, feedback: e.target.value })
                  }
                  placeholder="Provide constructive feedback, code review comments, or next steps..."
                  className="nx-input w-full px-3 py-2 rounded-xl text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-[var(--nx-text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={evalForm.allow_resubmit}
                  onChange={(e) =>
                    setEvalForm({
                      ...evalForm,
                      allow_resubmit: e.target.checked,
                    })
                  }
                  className="checkbox checkbox-primary checkbox-xs"
                />
                Allow student to upload a resubmission after this evaluation
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReviewTarget(null)}
                  className="px-4 py-2 bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[var(--nx-text-primary)] text-sm font-medium rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEval}
                  className="px-4 py-2 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl disabled:opacity-60 transition-colors"
                >
                  {savingEval ? 'Saving...' : 'Save Evaluation'}
                </button>
              </div>
            </form>

            {/* Evaluation Audit History */}
            {reviewTarget.evaluation_history &&
              reviewTarget.evaluation_history.length > 0 && (
                <div className="border-t border-[var(--nx-border)] pt-3 space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--nx-text-secondary)]">
                    Evaluation Audit Trail
                  </h4>
                  <div className="space-y-1.5">
                    {reviewTarget.evaluation_history.map((eh) => (
                      <div
                        key={eh.id}
                        className="p-2.5 rounded-xl bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between font-semibold text-[var(--nx-text-primary)]">
                          <span className="capitalize">
                            {eh.status.replace('_', ' ')} • v{eh.version_number}
                          </span>
                          <span>
                            {eh.marks !== null
                              ? `${eh.marks}/${eh.max_marks}`
                              : 'No score'}
                          </span>
                        </div>
                        {(eh.incomplete_reason || eh.feedback) && (
                          <p className="text-[var(--nx-text-secondary)]">
                            {eh.incomplete_reason || eh.feedback}
                          </p>
                        )}
                        <p className="text-[11px] text-[var(--nx-text-secondary)]">
                          {eh.evaluator_name || 'Teacher'} •{' '}
                          {new Date(eh.evaluated_at).toLocaleString()}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
          </div>
        ) : null}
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
