'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { toast } from 'react-toastify';
import {
  FileCheck,
  Award,
  Download,
  AlertTriangle,
  ArrowRight,
  Clock,
  Upload,
  BookOpen,
  Calendar,
  Paperclip,
  Lock,
  X,
} from 'lucide-react';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import { useAuth } from '@/contexts/AuthContext';
import {
  Assignment,
  AssignmentSubmission,
  Course,
  SubjectAssignmentSummary,
} from '@/types';
import Loader from '@/components/common/Loader';
import Modal from '@/components/common/Modal';
import EmptyState from '@/components/common/EmptyState';
import {
  SubmissionStatusBadge,
  formatFileSize,
  toProtectedDownloadUrl,
} from '@/components/assignments/AssignmentBadges';

export default function StudentSubmissionsPage() {
  const { selectedCourse } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [subjects, setSubjects] = useState<SubjectAssignmentSummary[]>([]);
  const [courseAssignments, setCourseAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [loading, setLoading] = useState(true);

  const [courseFilter, setCourseFilter] = useState(
    selectedCourse?.id ? String(selectedCourse.id) : ''
  );
  const manualCourseSelect = useRef(false);
  const [subjectFilter, setSubjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  // Upload modal state right inside Submissions
  const [uploadTarget, setUploadTarget] = useState<Assignment | null>(null);
  const [submitFile, setSubmitFile] = useState<File | null>(null);
  const [submitNotes, setSubmitNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // 1. Load enrolled courses & sync selectedCourse on hydration
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<Course[]>('/courses/enrolled');
        if (!active) return;
        const list = res.data || [];
        setCourses(list);
        if (
          list.length > 0 &&
          selectedCourse?.id &&
          !manualCourseSelect.current &&
          list.some((c) => Number(c.id) === Number(selectedCourse.id))
        ) {
          setCourseFilter(String(selectedCourse.id));
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedCourse?.id]);

  // 2. Load subjects (for active course OR all enrolled courses) + assignments + submissions
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const params = new URLSearchParams();
        if (courseFilter) params.append('course_id', courseFilter);
        if (subjectFilter) params.append('module_id', subjectFilter);
        if (statusFilter) params.append('status', statusFilter);

        const targetCourseIds = courseFilter
          ? [courseFilter]
          : courses.map((c) => String(c.id));

        const [subjResults, assignRes, subRes] = await Promise.all([
          Promise.all(
            targetCourseIds.map((cid) =>
              apiClient
                .get<{
                  course: Course;
                  subjects: SubjectAssignmentSummary[];
                }>(`/courses/${cid}/subjects`)
                .catch(() => null)
            )
          ),
          apiClient.get<Assignment[]>('/assignments'),
          apiClient.get<AssignmentSubmission[]>(
            `/student/submissions?${params.toString()}`
          ),
        ]);

        if (!active) return;

        const mergedSubjects: SubjectAssignmentSummary[] = [];
        for (const r of subjResults) {
          if (r && r.success && r.data?.subjects) {
            mergedSubjects.push(...r.data.subjects);
          }
        }
        setSubjects(mergedSubjects);

        if (assignRes.success) {
          const allAssigns = assignRes.data || [];
          const scoped = courseFilter
            ? allAssigns.filter(
                (a) => String(a.course_id) === String(courseFilter)
              )
            : allAssigns;
          setCourseAssignments(scoped);
        }

        if (subRes.success) {
          setSubmissions(subRes.data || []);
        }
      } catch (err) {
        if (active) {
          toast.error(
            extractErrorMessage(err, 'Failed to load your submissions')
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [courseFilter, subjectFilter, statusFilter, refreshTick, courses]);

  const canUploadForAssignment = (a: Assignment): {
    allowed: boolean;
    reason?: string;
    isResubmit: boolean;
    pastDueBlocked?: boolean;
  } => {
    if (a.status === 'closed' || a.status === 'archived' || a.status === 'draft') {
      return {
        allowed: false,
        reason: 'Submissions are closed for this assignment.',
        isResubmit: false,
      };
    }
    const deadlinePassed =
      Boolean(a.due_date) && new Date() > new Date(a.due_date!);
    if (deadlinePassed && !a.allow_late_submission) {
      return {
        allowed: false,
        reason: `Deadline passed (${new Date(a.due_date!).toLocaleString()}). Late submission is disabled by your teacher.`,
        isResubmit: Boolean(a.submission_id),
        pastDueBlocked: true,
      };
    }
    if (!a.submission_id) {
      return { allowed: true, isResubmit: false };
    }
    if (a.allow_resubmit) {
      return { allowed: true, isResubmit: true };
    }
    if ((a.allow_resubmission ?? true) && a.submission_status !== 'evaluated') {
      return { allowed: true, isResubmit: true };
    }
    if (a.submission_status === 'evaluated') {
      return {
        allowed: false,
        reason: 'Already evaluated by teacher.',
        isResubmit: false,
      };
    }
    return {
      allowed: false,
      reason: 'Already submitted.',
      isResubmit: false,
    };
  };

  const openUploadModal = (assignment: Assignment) => {
    setUploadTarget(assignment);
    setSubmitFile(null);
    setSubmitNotes('');
  };

  const handleFilePick = (file: File | null) => {
    if (!file || !uploadTarget) {
      setSubmitFile(null);
      return;
    }
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (
      uploadTarget.allowed_file_types &&
      uploadTarget.allowed_file_types.length > 0 &&
      !uploadTarget.allowed_file_types.includes(ext)
    ) {
      toast.error(
        `File type .${ext || 'unknown'} is not allowed. Accepted: ${uploadTarget.allowed_file_types.map((e) => `.${e}`).join(', ')}`
      );
      return;
    }
    const maxMb = uploadTarget.max_file_size_mb ?? 10;
    if (file.size > maxMb * 1024 * 1024) {
      toast.error(`File exceeds maximum allowed size (${maxMb} MB)`);
      return;
    }
    setSubmitFile(file);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadTarget) return;
    if (!submitFile && !submitNotes.trim()) {
      toast.error('Please select a file or enter submission comments');
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      if (submitFile) fd.append('file', submitFile);
      if (submitNotes.trim()) fd.append('submission_text', submitNotes.trim());

      await apiClient.post(`/student/assignments/${uploadTarget.id}/submit`, fd);
      toast.success('Assignment uploaded successfully!');
      setUploadTarget(null);
      setSubmitFile(null);
      setSubmitNotes('');
      setRefreshTick((t) => t + 1);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to upload assignment'));
    } finally {
      setSubmitting(false);
    }
  };

  const evaluatedSubs = submissions.filter(
    (s) =>
      s.status === 'evaluated' &&
      s.marks !== null &&
      s.marks !== undefined &&
      (s.max_marks ?? 100) > 0
  );
  const avgPct =
    evaluatedSubs.length > 0
      ? Math.round(
          evaluatedSubs.reduce(
            (acc, s) => acc + ((s.marks || 0) / (s.max_marks || 100)) * 100,
            0
          ) / evaluatedSubs.length
        )
      : null;

  const visibleSubjects = subjects.filter((s) =>
    subjectFilter ? String(s.id) === String(subjectFilter) : true
  );

  // Show subjects that currently have published assignments first so active uploads are immediately visible
  const sortedVisibleSubjects = [...visibleSubjects].sort((a, b) => {
    const aHas = courseAssignments.some((x) => Number(x.module_id) === Number(a.id)) ? 1 : 0;
    const bHas = courseAssignments.some((x) => Number(x.module_id) === Number(b.id)) ? 1 : 0;
    if (aHas !== bHas) return bHas - aHas;
    return a.module_number - b.module_number;
  });

  const unlinkedAssignments = courseAssignments.filter(
    (a) =>
      !a.module_id &&
      (!subjectFilter || String(a.module_id || '') === subjectFilter)
  );

  const acceptExtString =
    uploadTarget?.allowed_file_types && uploadTarget.allowed_file_types.length > 0
      ? uploadTarget.allowed_file_types.map((e) => `.${e}`).join(',')
      : '.pdf,.doc,.docx,.ppt,.pptx,.zip,.txt,.java,.py,.c,.cpp,.sql,.png,.jpg,.jpeg';

  return (
    <div className="space-y-6">
      <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-5">
        <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">
          My Submissions & Upload Center
        </h1>
        <p className="text-sm text-[var(--nx-text-secondary)] mt-1">
          Upload completed assignments directly from your course subject list, and track grades, teacher feedback, and submission versions.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
          <select
            value={courseFilter}
            onChange={(e) => {
              manualCourseSelect.current = true;
              const val = e.target.value;
              setLoading(true);
              setCourseFilter(val);
              setSubjectFilter('');
            }}
            className="nx-input px-3.5 py-2.5 rounded-xl text-sm font-medium"
            aria-label="Filter submissions by course"
          >
            <option value="">All Enrolled Courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.course_code ? `${c.course_code} — ${c.title}` : c.title}
              </option>
            ))}
          </select>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="nx-input px-3.5 py-2.5 rounded-xl text-sm font-medium"
            aria-label="Filter submissions by subject"
          >
            <option value="">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.course_code ? `[${s.course_code}] ` : ''}Module {s.module_number}: {s.title}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="nx-input px-3.5 py-2.5 rounded-xl text-sm font-medium"
            aria-label="Filter submissions by status"
          >
            <option value="">All Statuses</option>
            <option value="submitted">Submitted</option>
            <option value="under_evaluation">Under Evaluation</option>
            <option value="evaluated">Evaluated</option>
            <option value="incomplete">Incomplete</option>
            <option value="needs_resubmission">Needs Resubmission</option>
          </select>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
          <p className="text-xs font-medium text-[var(--nx-text-secondary)] uppercase">
            Course Assignments
          </p>
          <p className="text-2xl font-bold text-[var(--nx-text-primary)] mt-1">
            {courseAssignments.length}
          </p>
        </div>
        <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
          <p className="text-xs font-medium text-[var(--nx-text-secondary)] uppercase">
            Submitted
          </p>
          <p className="text-2xl font-bold text-[#A78BFA] mt-1">
            {submissions.length}
          </p>
        </div>
        <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
          <p className="text-xs font-medium text-[var(--nx-text-secondary)] uppercase">
            Evaluated
          </p>
          <p className="text-2xl font-bold text-[#10B981] mt-1">
            {evaluatedSubs.length}
          </p>
        </div>
        <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
          <p className="text-xs font-medium text-[var(--nx-text-secondary)] uppercase">
            Average Score
          </p>
          <p className="text-2xl font-bold text-[#22D3EE] mt-1">
            {avgPct !== null ? `${avgPct}%` : '—'}
          </p>
        </div>
      </div>

      {loading ? (
        <Loader text="Loading subjects and submissions..." />
      ) : (
        <div className="space-y-8">
          {/* Subject List with Direct Upload Option */}
          {sortedVisibleSubjects.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[var(--nx-text-primary)] flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#A78BFA]" />
                  <span>Subject List — Upload Assignments</span>
                </h2>
                <span className="text-xs text-[var(--nx-text-secondary)]">
                  {sortedVisibleSubjects.length} subject
                  {sortedVisibleSubjects.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="space-y-3">
                {sortedVisibleSubjects.map((sub) => {
                  const subAssignments = courseAssignments.filter(
                    (a) => Number(a.module_id) === Number(sub.id)
                  );
                  return (
                    <div
                      key={sub.id}
                      className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-5 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {sub.course_code && (
                            <span className="px-2.5 py-0.5 rounded-lg bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[var(--nx-text-primary)] text-xs font-bold">
                              {sub.course_code}
                            </span>
                          )}
                          <span className="px-2.5 py-0.5 rounded-lg bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30 text-xs font-semibold">
                            Subject {sub.module_number}
                          </span>
                          <h3 className="text-base font-bold text-[var(--nx-text-primary)]">
                            {sub.title}
                          </h3>
                        </div>
                        <span className="text-xs font-medium text-[var(--nx-text-secondary)]">
                          {subAssignments.length} assignment
                          {subAssignments.length === 1 ? '' : 's'}
                        </span>
                      </div>

                      {subAssignments.length === 0 ? (
                        <p className="text-xs text-[var(--nx-text-secondary)] bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl px-3.5 py-2.5">
                          No assignments published for this subject yet.
                        </p>
                      ) : (
                        <div className="divide-y divide-[var(--nx-border)] border border-[var(--nx-border)] rounded-xl overflow-hidden">
                          {subAssignments.map((a) => {
                            const eligibility = canUploadForAssignment(a);
                            const subStatus = a.submission_id
                              ? a.submission_status
                              : 'not_submitted';
                            return (
                              <div
                                key={a.id}
                                className="p-3.5 bg-[var(--nx-elevated)] flex flex-col md:flex-row md:items-center justify-between gap-3"
                              >
                                <div className="space-y-1 min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <SubmissionStatusBadge
                                      status={subStatus}
                                      isLate={a.is_late}
                                    />
                                    <span className="font-bold text-sm text-[var(--nx-text-primary)]">
                                      {a.title}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--nx-text-secondary)]">
                                    <span>Max Marks: {a.max_marks}</span>
                                    <span className="inline-flex items-center gap-1">
                                      <Calendar className="w-3.5 h-3.5 text-[#22D3EE]" />
                                      {a.due_date
                                        ? `Due ${new Date(a.due_date).toLocaleString()}`
                                        : 'No deadline'}
                                    </span>
                                    {!eligibility.allowed && eligibility.reason && (
                                      <span className="text-[#F59E0B] font-medium">
                                        {eligibility.reason}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                  {(a.attachments?.length || 0) > 0 ||
                                  a.attachment_url ? (
                                    <a
                                      href={`/api/student/assignments/${a.id}/download`}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-[var(--nx-card)] border border-[var(--nx-border)] hover:border-[#8B5CF6]/40 text-[var(--nx-text-primary)] text-xs font-semibold rounded-xl transition-colors"
                                    >
                                      <Download className="w-3.5 h-3.5" /> Brief
                                    </a>
                                  ) : null}

                                  {eligibility.allowed ? (
                                    <button
                                      type="button"
                                      onClick={() => openUploadModal(a)}
                                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold rounded-xl transition-colors"
                                    >
                                      <Upload className="w-3.5 h-3.5" />
                                      {eligibility.isResubmit
                                        ? 'Upload Resubmission'
                                        : 'Upload Assignment'}
                                    </button>
                                  ) : eligibility.pastDueBlocked ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        toast.error(
                                          eligibility.reason ||
                                            'Submission deadline has passed.'
                                        )
                                      }
                                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-500/15 border border-amber-500/30 text-[#F59E0B] text-xs font-semibold rounded-xl"
                                    >
                                      <Lock className="w-3.5 h-3.5" />
                                      Deadline Passed
                                    </button>
                                  ) : (
                                    <Link
                                      href={`/student/assignments?assignment_id=${a.id}&course_id=${a.course_id}`}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-[var(--nx-card)] border border-[var(--nx-border)] hover:border-[#8B5CF6]/40 text-[var(--nx-text-primary)] text-xs font-semibold rounded-xl transition-colors"
                                    >
                                      Details <ArrowRight className="w-3.5 h-3.5" />
                                    </Link>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Unlinked assignments (if any exist without module_id) */}
          {unlinkedAssignments.length > 0 && (
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-[var(--nx-text-primary)]">
                General Course Assignments
              </h3>
              <div className="space-y-2">
                {unlinkedAssignments.map((a) => {
                  const eligibility = canUploadForAssignment(a);
                  return (
                    <div
                      key={a.id}
                      className="p-3 bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-semibold text-sm text-[var(--nx-text-primary)]">
                          {a.title}
                        </p>
                        <p className="text-xs text-[var(--nx-text-secondary)]">
                          Max Marks: {a.max_marks}
                        </p>
                      </div>
                      {eligibility.allowed ? (
                        <button
                          type="button"
                          onClick={() => openUploadModal(a)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold rounded-xl transition-colors"
                        >
                          <Upload className="w-3.5 h-3.5" /> Upload Assignment
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Submitted History List */}
          <div className="space-y-3">
            <h2 className="text-base font-bold text-[var(--nx-text-primary)] flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-[#10B981]" />
              <span>Submitted Assignments History ({submissions.length})</span>
            </h2>

            {submissions.length === 0 ? (
              <EmptyState
                icon={FileCheck}
                title="No Submissions Recorded Yet"
                description="Use the Upload Assignment button in any subject above to submit your work."
              />
            ) : (
              <div className="space-y-3">
                {submissions.map((s) => (
                  <div
                    key={s.id}
                    className="bg-[var(--nx-card)] border border-[var(--nx-border)] hover:border-[#8B5CF6]/40 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors"
                  >
                    <div className="space-y-2 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <SubmissionStatusBadge
                          status={s.status}
                          isLate={s.is_late}
                        />
                        {s.subject_name && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30 text-xs font-semibold">
                            {s.subject_name}
                          </span>
                        )}
                        <span className="text-xs text-[var(--nx-text-secondary)]">
                          {s.course_code ? `${s.course_code} • ` : ''}
                          {s.course_title}
                        </span>
                      </div>

                      <h3 className="text-lg font-bold text-[var(--nx-text-primary)]">
                        {s.assignment_title}
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--nx-text-secondary)]">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          Submitted {new Date(s.submitted_at).toLocaleString()}{' '}
                          (v{s.current_version ?? 1})
                        </span>
                        {s.original_filename && (
                          <span>
                            File: <strong className="text-[var(--nx-text-primary)]">{s.original_filename}</strong>{' '}
                            {formatFileSize(s.file_size)}
                          </span>
                        )}
                      </div>

                      {(s.status === 'incomplete' ||
                        s.status === 'needs_resubmission') &&
                        (s.incomplete_reason || s.feedback) && (
                          <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-[#F59E0B] flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#F59E0B]" />
                            <span>{s.incomplete_reason || s.feedback}</span>
                          </div>
                        )}

                      {s.status === 'evaluated' && s.feedback && (
                        <p className="text-xs text-[var(--nx-text-secondary)] bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl p-2.5">
                          <strong className="text-[var(--nx-text-primary)]">
                            Teacher Feedback:
                          </strong>{' '}
                          {s.feedback}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      {s.marks !== null && s.marks !== undefined && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-sm font-bold text-[#10B981]">
                          <Award className="w-4 h-4" />
                          {s.marks}/{s.max_marks ?? 100}
                        </span>
                      )}

                      {s.file_url && (
                        <a
                          href={toProtectedDownloadUrl(s.file_url, true) || '#'}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[var(--nx-elevated)] border border-[var(--nx-border)] hover:border-[#8B5CF6]/40 text-[var(--nx-text-primary)] text-xs font-semibold rounded-xl transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" /> Download My File
                        </a>
                      )}

                      <Link
                        href={`/student/assignments?assignment_id=${s.assignment_id}&course_id=${s.course_id || ''}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold rounded-xl transition-colors"
                      >
                        <span>
                          {s.allow_resubmit ||
                          s.status === 'incomplete' ||
                          s.status === 'needs_resubmission'
                            ? 'Resubmit / Details'
                            : 'View Details'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Upload Assignment Modal directly in Submissions */}
      <Modal
        isOpen={Boolean(uploadTarget)}
        onClose={() => {
          setUploadTarget(null);
          setSubmitFile(null);
          setSubmitNotes('');
        }}
        title={
          uploadTarget
            ? `Upload Submission — ${uploadTarget.title}`
            : 'Upload Submission'
        }
      >
        {uploadTarget && (
          <form onSubmit={handleUploadSubmit} className="space-y-4">
            <div className="p-3 rounded-xl bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-xs space-y-1">
              {uploadTarget.subject_name && (
                <p className="font-semibold text-[#A78BFA]">
                  Subject: {uploadTarget.subject_name}
                </p>
              )}
              <p className="text-[var(--nx-text-secondary)]">
                Max Marks: <strong className="text-[var(--nx-text-primary)]">{uploadTarget.max_marks}</strong> • Max Size:{' '}
                <strong className="text-[var(--nx-text-primary)]">{uploadTarget.max_file_size_mb ?? 10} MB</strong>
              </p>
              <p className="text-[var(--nx-text-secondary)]">
                Allowed Formats:{' '}
                <span className="font-semibold uppercase text-[var(--nx-text-primary)]">
                  {uploadTarget.allowed_file_types?.length
                    ? uploadTarget.allowed_file_types.join(', ')
                    : 'PDF, DOC, DOCX, ZIP, TXT, JAVA, PY, C, CPP, SQL, Images'}
                </span>
              </p>
            </div>

            {((uploadTarget.attachments && uploadTarget.attachments.length > 0) ||
              uploadTarget.attachment_url) && (
              <a
                href={`/api/student/assignments/${uploadTarget.id}/download`}
                className="flex items-center justify-between px-3.5 py-2 bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 border border-[#8B5CF6]/30 text-[#A78BFA] rounded-xl text-xs font-semibold transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5" /> Download Teacher
                  Assignment File
                </span>
                <Download className="w-4 h-4" />
              </a>
            )}

            <div>
              <label className="flex items-center justify-center gap-2 px-4 py-4 border-2 border-dashed border-[var(--nx-border)] hover:border-[#8B5CF6]/60 rounded-xl cursor-pointer bg-[var(--nx-elevated)] text-xs font-semibold text-[var(--nx-text-primary)] transition-colors">
                <Upload className="w-4 h-4 text-[#A78BFA]" />
                <span>
                  {submitFile
                    ? `${submitFile.name} (${formatFileSize(submitFile.size)})`
                    : 'Choose assignment file to upload'}
                </span>
                <input
                  type="file"
                  accept={acceptExtString}
                  className="hidden"
                  onChange={(e) => handleFilePick(e.target.files?.[0] || null)}
                />
              </label>
              {submitFile && (
                <button
                  type="button"
                  onClick={() => setSubmitFile(null)}
                  className="mt-1.5 inline-flex items-center gap-1 text-xs text-[#F43F5E] hover:underline"
                >
                  <X className="w-3.5 h-3.5" /> Remove selected file
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--nx-text-secondary)] mb-1">
                Comments / Implementation Notes (optional)
              </label>
              <textarea
                rows={3}
                value={submitNotes}
                onChange={(e) => setSubmitNotes(e.target.value)}
                placeholder="Write optional comments for your teacher..."
                className="nx-input w-full px-3.5 py-2.5 rounded-xl text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setUploadTarget(null)}
                className="px-4 py-2 text-sm font-medium text-[var(--nx-text-primary)] bg-[var(--nx-elevated)] border border-[var(--nx-border)] hover:border-[#8B5CF6]/40 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#8B5CF6] hover:bg-[#7C3AED] rounded-xl disabled:opacity-60 transition-colors"
              >
                {submitting ? 'Uploading...' : 'Submit Assignment'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
