'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { toast } from 'react-toastify';
import {
  FileText,
  Calendar,
  BookOpen,
  ArrowLeft,
  Search,
  Paperclip,
  Download,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Award,
  History,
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

interface DetailedAssignment extends Assignment {
  submission?: AssignmentSubmission | null;
}

function StudentAssignmentsContent() {
  const { selectedCourse, selectCourse } = useAuth();
  const searchParams = useSearchParams();
  const deepAssignmentId = searchParams.get('assignment_id');
  const deepCourseId = searchParams.get('course_id');

  const [courses, setCourses] = useState<Course[]>([]);
  const [manualCourseId, setManualCourseId] = useState<string>('');

  const [subjects, setSubjects] = useState<SubjectAssignmentSummary[]>([]);
  const [selectedSubject, setSelectedSubject] =
    useState<SubjectAssignmentSummary | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [courseAssignments, setCourseAssignments] = useState<Assignment[]>([]);

  const [loadingCourses, setLoadingCourses] = useState(true);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [loadingAssignments, setLoadingAssignments] = useState(false);

  const [subjectSearch, setSubjectSearch] = useState('');
  const [assignmentSearch, setAssignmentSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [detailTarget, setDetailTarget] = useState<DetailedAssignment | null>(
    null
  );
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [submitFile, setSubmitFile] = useState<File | null>(null);
  const [submitNotes, setSubmitNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
          !deepCourseId &&
          selectedCourse?.id &&
          !list.some((c) => Number(c.id) === Number(selectedCourse.id))
        ) {
          selectCourse(list[0]);
        }
      } catch (err) {
        if (active) {
          toast.error(
            extractErrorMessage(err, 'Failed to load enrolled courses')
          );
        }
      } finally {
        if (active) setLoadingCourses(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [deepCourseId, selectedCourse?.id, selectCourse]);

  const isEnrolledCourse = (id?: string | number | null) =>
    Boolean(id) && courses.some((c) => Number(c.id) === Number(id));

  const activeCourseId = loadingCourses || courses.length === 0
    ? ''
    : manualCourseId && isEnrolledCourse(manualCourseId)
      ? manualCourseId
      : deepCourseId
        ? deepCourseId
        : selectedCourse?.id && isEnrolledCourse(selectedCourse.id)
          ? String(selectedCourse.id)
          : String(courses[0].id);

  const loadSubjects = useCallback(async (courseId: string) => {
    if (!courseId) return;
    setLoadingSubjects(true);
    try {
      const [sRes, aRes] = await Promise.all([
        apiClient.get<{
          course: Course;
          subjects: SubjectAssignmentSummary[];
        }>(`/courses/${courseId}/subjects`),
        apiClient.get<Assignment[]>('/assignments'),
      ]);
      if (sRes.success && sRes.data) {
        setSubjects(sRes.data.subjects || []);
      }
      if (aRes.success) {
        setCourseAssignments(
          (aRes.data || []).filter((a) => String(a.course_id) === String(courseId))
        );
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load subjects'));
    } finally {
      setLoadingSubjects(false);
    }
  }, []);

  useEffect(() => {
    if (!activeCourseId) return;
    let active = true;
    (async () => {
      await Promise.resolve();
      if (!active) return;
      setLoadingSubjects(true);
      try {
        const [sRes, aRes] = await Promise.all([
          apiClient.get<{
            course: Course;
            subjects: SubjectAssignmentSummary[];
          }>(`/courses/${activeCourseId}/subjects`),
          apiClient.get<Assignment[]>('/assignments'),
        ]);
        if (active && sRes.success && sRes.data) {
          setSubjects(sRes.data.subjects || []);
        }
        if (active && aRes.success) {
          setCourseAssignments(
            (aRes.data || []).filter(
              (a) => String(a.course_id) === String(activeCourseId)
            )
          );
        }
      } catch (err) {
        if (active) {
          toast.error(extractErrorMessage(err, 'Failed to load subjects'));
        }
      } finally {
        if (active) setLoadingSubjects(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeCourseId]);

  const loadSubjectAssignments = useCallback(async (subjectId: number) => {
    setLoadingAssignments(true);
    try {
      const res = await apiClient.get<{
        subject: SubjectAssignmentSummary;
        assignments: Assignment[];
      }>(`/student/subjects/${subjectId}/assignments`);
      if (res.success && res.data) {
        setAssignments(res.data.assignments || []);
      }
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Failed to load subject assignments')
      );
    } finally {
      setLoadingAssignments(false);
    }
  }, []);

  const openAssignmentDetail = useCallback(async (assignmentId: number) => {
    setLoadingDetail(true);
    setSubmitFile(null);
    setSubmitNotes('');
    try {
      const res = await apiClient.get<DetailedAssignment>(
        `/student/assignments/${assignmentId}`
      );
      if (res.success && res.data) {
        setDetailTarget(res.data);
      }
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Failed to load assignment details')
      );
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    if (!deepAssignmentId) return;
    const parsedId = Number(deepAssignmentId);
    if (!Number.isInteger(parsedId) || parsedId <= 0) return;
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<DetailedAssignment>(
          `/student/assignments/${parsedId}`
        );
        if (active && res.success && res.data) {
          setDetailTarget(res.data);
        }
      } catch (err) {
        if (active) {
          toast.error(
            extractErrorMessage(err, 'Failed to load assignment details')
          );
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [deepAssignmentId]);

  const openSubject = (sub: SubjectAssignmentSummary) => {
    setSelectedSubject(sub);
    setAssignmentSearch('');
    setStatusFilter('all');
    loadSubjectAssignments(sub.id);
  };

  const handleFilePick = (file: File | null) => {
    if (!file || !detailTarget) {
      setSubmitFile(null);
      return;
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (
      detailTarget.allowed_file_types &&
      detailTarget.allowed_file_types.length > 0 &&
      !detailTarget.allowed_file_types.includes(ext)
    ) {
      toast.error(
        `File type .${ext || 'unknown'} is not allowed. Accepted formats: ${detailTarget.allowed_file_types.map((e) => `.${e}`).join(', ')}`
      );
      return;
    }

    const maxMb = detailTarget.max_file_size_mb ?? 10;
    if (file.size > maxMb * 1024 * 1024) {
      toast.error(`File exceeds maximum size limit of ${maxMb} MB`);
      return;
    }

    setSubmitFile(file);
  };

  const handleSubmitWork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailTarget) return;
    if (!submitFile && !submitNotes.trim()) {
      toast.error('Please upload a file or enter submission comments');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      if (submitFile) fd.append('file', submitFile);
      if (submitNotes.trim()) fd.append('submission_text', submitNotes.trim());

      await apiClient.post(
        `/student/assignments/${detailTarget.id}/submit`,
        fd
      );
      toast.success('Assignment submitted successfully!');
      await openAssignmentDetail(detailTarget.id);
      if (selectedSubject) {
        await loadSubjectAssignments(selectedSubject.id);
      }
      if (activeCourseId) {
        await loadSubjects(activeCourseId);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Submission failed'));
    } finally {
      setSubmitting(false);
    }
  };

  const activeCourse =
    courses.find((c) => Number(c.id) === Number(activeCourseId)) ||
    courses[0] ||
    selectedCourse;

  const filteredSubjects = subjects.filter((s) => {
    const q = subjectSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      s.title.toLowerCase().includes(q) ||
      `module ${s.module_number}`.includes(q) ||
      s.syllabus_content.toLowerCase().includes(q)
    );
  });

  const filteredAssignments = assignments.filter((a) => {
    const subStatus = a.submission_status;
    if (statusFilter === 'not_submitted' && a.submission_id) return false;
    if (statusFilter === 'submitted' && subStatus !== 'submitted' && subStatus !== 'under_evaluation') {
      return false;
    }
    if (statusFilter === 'evaluated' && subStatus !== 'evaluated') return false;
    if (
      statusFilter === 'action_needed' &&
      subStatus !== 'incomplete' &&
      subStatus !== 'needs_resubmission'
    ) {
      return false;
    }

    const q = assignmentSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      a.title.toLowerCase().includes(q) ||
      (a.description || '').toLowerCase().includes(q)
    );
  });

  if (loadingCourses) return <Loader text="Loading your enrolled courses..." />;

  if (courses.length === 0) {
    return (
      <EmptyState
        icon={BookOpen}
        title="No Enrolled Courses Yet"
        description="Enroll in an official course first to view subjects and submit assignments."
      />
    );
  }

  const totalPublished = subjects.reduce((s, x) => s + x.total_assignments, 0);
  const totalSubmitted = subjects.reduce((s, x) => s + x.total_submissions, 0);
  const totalEvaluated = subjects.reduce((s, x) => s + x.evaluated_count, 0);
  const totalPending = subjects.reduce((s, x) => s + x.pending_evaluations, 0);

  const canStudentSubmit = (item: DetailedAssignment): boolean => {
    if (item.status === 'closed' || item.status === 'draft' || item.status === 'archived') {
      return false;
    }
    const deadlinePassed =
      Boolean(item.due_date) && new Date() > new Date(item.due_date!);
    if (deadlinePassed && !item.allow_late_submission) {
      return false;
    }
    const sub = item.submission;
    if (!sub) return true;
    if (sub.allow_resubmit) return true;
    if (
      (item.allow_resubmission ?? true) &&
      sub.status !== 'evaluated'
    ) {
      return true;
    }
    return false;
  };

  const acceptExtString =
    detailTarget?.allowed_file_types && detailTarget.allowed_file_types.length > 0
      ? detailTarget.allowed_file_types.map((e) => `.${e}`).join(',')
      : '.pdf,.doc,.docx,.ppt,.pptx,.zip,.txt,.java,.py,.c,.cpp,.sql,.png,.jpg,.jpeg';

  return (
    <div className="space-y-6 min-w-0">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4 sm:p-5 min-w-0">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--nx-accent-text)] mb-1">
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Subject-wise Assignments</span>
            {activeCourse?.course_code && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)] border border-[var(--nx-pill-border)]">
                {activeCourse.course_code}
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--nx-text-primary)] break-words">
            {selectedSubject ? selectedSubject.title : 'Choose a Subject'}
          </h1>
          <p className="text-sm text-[var(--nx-text-secondary)] mt-0.5 break-words">
            {selectedSubject
              ? `Module ${selectedSubject.module_number} • ${selectedSubject.course_title}`
              : 'Browse assignments organized by syllabus subjects, download briefs, and track grades.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 w-full lg:w-auto min-w-0 max-w-full">
          <select
            value={activeCourseId}
            onChange={(e) => {
              const nextId = e.target.value;
              setSelectedSubject(null);
              setAssignments([]);
              setLoadingSubjects(Boolean(nextId));
              setManualCourseId(nextId);
              const matched = courses.find((c) => String(c.id) === nextId);
              if (matched) selectCourse(matched);
            }}
            className="nx-input w-full lg:w-auto lg:max-w-md xl:max-w-lg max-w-full min-w-0 box-border truncate px-3.5 py-2.5 rounded-xl text-sm font-medium"
            aria-label="Select enrolled course"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.course_code ? `${c.course_code} — ${c.title}` : c.title}
              </option>
            ))}
          </select>

          {selectedSubject && (
            <button
              type="button"
              onClick={() => setSelectedSubject(null)}
              className="nx-btn nx-btn-secondary px-3.5 py-2.5 text-sm font-medium"
            >
              <ArrowLeft className="w-4 h-4" /> All Subjects
            </button>
          )}
        </div>
      </div>

      {/* Stage 1: Subject List */}
      {!selectedSubject ? (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
              <p className="text-xs font-medium text-[var(--nx-text-secondary)] uppercase">
                Total Assignments
              </p>
              <p className="text-2xl font-bold text-[var(--nx-text-primary)] mt-1">
                {totalPublished}
              </p>
            </div>
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
              <p className="text-xs font-medium text-[var(--nx-text-secondary)] uppercase">
                Submitted
              </p>
              <p className="text-2xl font-bold text-[var(--nx-accent-text)] mt-1">
                {totalSubmitted}
              </p>
            </div>
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
              <p className="text-xs font-medium text-[var(--nx-text-secondary)] uppercase">
                Evaluated
              </p>
              <p className="text-2xl font-bold text-[#10B981] mt-1">
                {totalEvaluated}
              </p>
            </div>
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
              <p className="text-xs font-medium text-[var(--nx-text-secondary)] uppercase">
                Action / Pending
              </p>
              <p className="text-2xl font-bold text-[#F59E0B] mt-1">
                {totalPending}
              </p>
            </div>
          </div>

          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={subjectSearch}
              onChange={(e) => setSubjectSearch(e.target.value)}
              placeholder="Search course subjects..."
              className="nx-input w-full pl-10 pr-4 py-2.5 rounded-xl text-sm"
            />
          </div>

          {loadingSubjects ? (
            <Loader text="Loading subjects..." />
          ) : (
            <div className="space-y-6">
              {/* Direct Course Assignments Overview */}
              {courseAssignments.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--nx-text-secondary)]">
                      Published Assignments in{' '}
                      {activeCourse?.course_code || activeCourse?.title || 'This Course'}{' '}
                      ({courseAssignments.length})
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {courseAssignments.map((a) => {
                      const subStatus = a.submission_id
                        ? a.submission_status
                        : 'not_submitted';
                      return (
                        <div
                          key={a.id}
                          className="bg-[var(--nx-card)] border border-[var(--nx-pill-border)] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-[var(--nx-accent-border)] transition-colors"
                        >
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <SubmissionStatusBadge
                                status={subStatus}
                                isLate={a.is_late}
                              />
                              {a.subject_name && (
                                <span className="px-2.5 py-0.5 rounded-full bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)] border border-[var(--nx-pill-border)] text-xs font-semibold truncate max-w-full">
                                  {a.subject_name}
                                </span>
                              )}
                            </div>
                            <h3 className="text-base font-bold text-[var(--nx-text-primary)]">
                              {a.title}
                            </h3>
                            <p className="text-xs text-[var(--nx-text-secondary)]">
                              Max Marks: {a.max_marks}
                              {a.due_date
                                ? ` • Due ${new Date(a.due_date).toLocaleString()}`
                                : ' • Open deadline'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => openAssignmentDetail(a.id)}
                            className="nx-btn nx-btn-primary px-4 py-2 text-xs shrink-0"
                          >
                            {a.submission_id ? 'View / Manage' : 'View & Submit'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {filteredSubjects.length === 0 ? (
                <EmptyState
                  icon={BookOpen}
                  title="No Subjects Available"
                  description="Syllabus subjects for this course have not been added by your teacher yet."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                  {filteredSubjects.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => openSubject(sub)}
                      className="text-left group bg-[var(--nx-card)] border border-[var(--nx-border)] hover:border-[var(--nx-border-light)] rounded-2xl p-5 transition-all flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span className="px-2.5 py-1 rounded-lg bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)] border border-[var(--nx-pill-border)] text-xs font-semibold">
                            Subject {sub.module_number}
                          </span>
                          {sub.duration_hours && (
                            <span className="text-xs text-[var(--nx-text-secondary)]">
                              {sub.duration_hours}
                            </span>
                          )}
                        </div>
                        <h2 className="text-lg font-bold text-[var(--nx-text-primary)] group-hover:text-[var(--nx-accent-text)] transition-colors">
                          {sub.title}
                        </h2>
                        <p className="text-xs text-[var(--nx-text-secondary)] mt-1.5 line-clamp-2">
                          {sub.syllabus_content}
                        </p>
                      </div>

                      <div className="space-y-3 pt-3 border-t border-[var(--nx-border)]">
                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl py-2 px-1">
                            <p className="text-xs text-[var(--nx-text-secondary)]">Assignments</p>
                            <p className="text-sm font-bold text-[var(--nx-text-primary)]">
                              {sub.total_assignments}
                            </p>
                          </div>
                          <div className="bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl py-2 px-1">
                            <p className="text-xs text-[var(--nx-text-secondary)]">Submitted</p>
                            <p className="text-sm font-bold text-[var(--nx-accent-text)]">
                              {sub.total_submissions}
                            </p>
                          </div>
                          <div className="bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl py-2 px-1">
                            <p className="text-xs text-[var(--nx-text-secondary)]">Evaluated</p>
                            <p className="text-sm font-bold text-[#10B981]">
                              {sub.evaluated_count}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span
                            className={
                              sub.pending_evaluations > 0
                                ? 'text-[#F59E0B]'
                                : 'text-[#10B981]'
                            }
                          >
                            {sub.pending_evaluations > 0
                              ? `${sub.pending_evaluations} pending / action needed`
                              : 'All caught up'}
                          </span>
                          <span className="text-[var(--nx-accent-text)] group-hover:translate-x-0.5 transition-transform">
                            Open Subject →
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* Stage 2: Subject Assignments */
        <div className="space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
            <div className="flex flex-wrap gap-2">
              {[
                { key: 'all', label: 'All' },
                { key: 'not_submitted', label: 'Not Submitted' },
                { key: 'submitted', label: 'Submitted' },
                { key: 'evaluated', label: 'Evaluated' },
                { key: 'action_needed', label: 'Incomplete / Resubmit' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    statusFilter === tab.key
                      ? 'bg-[#506375] text-white'
                      : 'bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={assignmentSearch}
                onChange={(e) => setAssignmentSearch(e.target.value)}
                placeholder="Search assignment..."
                className="nx-input w-full pl-9 pr-3 py-2 rounded-xl text-sm"
              />
            </div>
          </div>

          {loadingAssignments ? (
            <Loader text="Loading assignments..." />
          ) : filteredAssignments.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No Assignments Found"
              description="No assignments match your current filter in this subject."
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredAssignments.map((a) => {
                const subStatus = a.submission_id
                  ? a.submission_status
                  : 'not_submitted';
                return (
                  <div
                    key={a.id}
                    className="bg-[var(--nx-card)] border border-[var(--nx-border)] hover:border-[var(--nx-border-light)] rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors"
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <SubmissionStatusBadge
                          status={subStatus}
                          isLate={a.is_late}
                        />
                        <span className="text-xs font-bold text-[var(--nx-text-primary)] bg-[var(--nx-elevated)] border border-[var(--nx-border)] px-2.5 py-0.5 rounded-full">
                          Max Marks: {a.max_marks}
                        </span>
                      </div>

                      <h3 className="text-lg font-bold text-[var(--nx-text-primary)]">
                        {a.title}
                      </h3>
                      {a.description && (
                        <p className="text-sm text-[var(--nx-text-secondary)] line-clamp-2">
                          {a.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--nx-text-secondary)] pt-1">
                        {a.teacher_name && <span>By {a.teacher_name}</span>}
                        {a.published_at && (
                          <span>
                            Published{' '}
                            {new Date(a.published_at).toLocaleDateString()}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-[var(--nx-accent-text)]" />
                          {a.due_date
                            ? `Due ${new Date(a.due_date).toLocaleString()}`
                            : 'No deadline'}
                        </span>
                      </div>

                      {a.submission_status === 'evaluated' &&
                        a.marks !== null &&
                        a.marks !== undefined && (
                          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs font-bold text-[#10B981]">
                            <Award className="w-3.5 h-3.5" />
                            Score: {a.marks} / {a.max_marks}
                          </div>
                        )}

                      {(a.submission_status === 'incomplete' ||
                        a.submission_status === 'needs_resubmission') &&
                        (a.incomplete_reason || a.feedback) && (
                          <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-[#F59E0B] flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{a.incomplete_reason || a.feedback}</span>
                          </div>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--nx-border)]">
                      {(a.attachments && a.attachments.length > 0) ||
                      a.attachment_url ? (
                        <a
                          href={`/api/student/assignments/${a.id}/download`}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--nx-accent-text)] hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" /> Download Brief
                        </a>
                      ) : (
                        <span className="text-xs text-[var(--nx-text-secondary)]">
                          No attachments
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => openAssignmentDetail(a.id)}
                        className="nx-btn nx-btn-primary px-4 py-2 text-xs"
                      >
                        {a.submission_id
                          ? 'View / Manage Submission'
                          : 'View & Submit'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Assignment Details & Submission Modal */}
      <Modal
        isOpen={loadingDetail || Boolean(detailTarget)}
        onClose={() => {
          setDetailTarget(null);
          setSubmitFile(null);
          setSubmitNotes('');
        }}
        title={detailTarget?.title || 'Loading Assignment...'}
      >
        {loadingDetail ? (
          <Loader text="Loading assignment details..." />
        ) : detailTarget ? (
          <div className="space-y-4 max-h-[78vh] overflow-y-auto pr-1">
            {/* Status + Meta */}
            <div className="flex flex-wrap items-center gap-2">
              <SubmissionStatusBadge
                status={
                  detailTarget.submission
                    ? detailTarget.submission.status
                    : 'not_submitted'
                }
                isLate={detailTarget.submission?.is_late}
              />
              {detailTarget.subject_name && (
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)] border border-[var(--nx-pill-border)] text-xs font-semibold">
                  {detailTarget.subject_name}
                </span>
              )}
              <span className="px-2.5 py-0.5 rounded-full bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[var(--nx-text-primary)] text-xs font-semibold">
                Max Marks: {detailTarget.max_marks}
              </span>
            </div>

            {/* Description & Instructions */}
            {detailTarget.description && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--nx-text-secondary)] mb-1">
                  Description
                </h4>
                <p className="text-sm text-[var(--nx-text-primary)] whitespace-pre-wrap">
                  {detailTarget.description}
                </p>
              </div>
            )}

            {detailTarget.instructions && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--nx-text-secondary)] mb-1">
                  Instructions
                </h4>
                <div className="p-3 bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl text-sm text-[var(--nx-text-primary)] whitespace-pre-wrap">
                  {detailTarget.instructions}
                </div>
              </div>
            )}

            {/* Requirements Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl p-3">
              <div className="flex items-center gap-2 text-[var(--nx-text-secondary)]">
                <Clock className="w-4 h-4 text-[var(--nx-accent-text)]" />
                <span>
                  Deadline:{' '}
                  <strong className="text-[var(--nx-text-primary)]">
                    {detailTarget.due_date
                      ? new Date(detailTarget.due_date).toLocaleString()
                      : 'Open deadline'}
                  </strong>
                </span>
              </div>
              <div className="text-[var(--nx-text-secondary)]">
                Max Size: <strong className="text-[var(--nx-text-primary)]">{detailTarget.max_file_size_mb ?? 10} MB</strong>{' '}
                • Late:{' '}
                <strong className="text-[var(--nx-text-primary)]">
                  {detailTarget.allow_late_submission ? 'Allowed' : 'Blocked'}
                </strong>
              </div>
              <div className="sm:col-span-2 text-[var(--nx-text-secondary)]">
                Allowed Formats:{' '}
                <span className="font-semibold uppercase text-[var(--nx-text-primary)]">
                  {detailTarget.allowed_file_types &&
                  detailTarget.allowed_file_types.length > 0
                    ? detailTarget.allowed_file_types.join(', ')
                    : 'PDF, DOC, DOCX, ZIP, TXT, JAVA, PY, C, CPP, SQL, Images'}
                </span>
              </div>
            </div>

            {/* Teacher Attachments Download */}
            {((detailTarget.attachments && detailTarget.attachments.length > 0) ||
              detailTarget.attachment_url) && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--nx-text-secondary)]">
                  Assignment Files
                </h4>
                {detailTarget.attachments && detailTarget.attachments.length > 0 ? (
                  detailTarget.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={`/api/student/assignments/${detailTarget.id}/download?attachmentId=${att.id}`}
                      className="flex items-center justify-between px-3.5 py-2.5 bg-[var(--nx-pill-bg)] hover:bg-[var(--nx-pill-hover)] border border-[var(--nx-pill-border)] text-[var(--nx-accent-text)] rounded-xl text-xs font-semibold transition-colors"
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <Paperclip className="w-3.5 h-3.5 shrink-0" />
                        {att.original_filename} {formatFileSize(att.file_size)}
                      </span>
                      <span className="inline-flex items-center gap-1 shrink-0">
                        <Download className="w-3.5 h-3.5" /> Download
                      </span>
                    </a>
                  ))
                ) : (
                  <a
                    href={`/api/student/assignments/${detailTarget.id}/download`}
                    className="flex items-center justify-between px-3.5 py-2.5 bg-[var(--nx-pill-bg)] hover:bg-[var(--nx-pill-hover)] border border-[var(--nx-pill-border)] text-[var(--nx-accent-text)] rounded-xl text-xs font-semibold transition-colors"
                  >
                    <span>Download Assignment Attachment</span>
                    <Download className="w-4 h-4" />
                  </a>
                )}
              </div>
            )}

            {/* Evaluation Result & Feedback */}
            {detailTarget.submission &&
              (detailTarget.submission.status === 'evaluated' ||
                detailTarget.submission.status === 'incomplete' ||
                detailTarget.submission.status === 'needs_resubmission') && (
                <div
                  className={`p-4 rounded-xl border ${
                    detailTarget.submission.status === 'evaluated'
                      ? 'bg-emerald-500/15 border-emerald-500/30'
                      : 'bg-amber-500/15 border-amber-500/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--nx-text-primary)] flex items-center gap-1.5">
                      {detailTarget.submission.status === 'evaluated' ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                          Teacher Evaluation
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-4 h-4 text-[#F59E0B]" />
                          Teacher Action Required
                        </>
                      )}
                    </span>
                    {detailTarget.submission.marks !== null && (
                      <span className="text-sm font-extrabold text-[#10B981]">
                        {detailTarget.submission.marks} /{' '}
                        {detailTarget.max_marks}
                      </span>
                    )}
                  </div>
                  {detailTarget.submission.incomplete_reason && (
                    <p className="text-xs font-semibold text-[#F59E0B] mb-1">
                      Reason: {detailTarget.submission.incomplete_reason}
                    </p>
                  )}
                  {detailTarget.submission.feedback && (
                    <p className="text-sm text-[var(--nx-text-primary)] whitespace-pre-wrap">
                      {detailTarget.submission.feedback}
                    </p>
                  )}
                  {detailTarget.submission.evaluator_name && (
                    <p className="text-[11px] text-[var(--nx-text-secondary)] mt-2">
                      Reviewed by {detailTarget.submission.evaluator_name}
                      {detailTarget.submission.evaluated_at
                        ? ` on ${new Date(detailTarget.submission.evaluated_at).toLocaleString()}`
                        : ''}
                    </p>
                  )}
                </div>
              )}

            {/* Submission / Resubmission Upload Form */}
            {canStudentSubmit(detailTarget) ? (
              <form
                onSubmit={handleSubmitWork}
                className="space-y-3 border-t border-[var(--nx-border)] pt-4"
              >
                <h4 className="text-sm font-bold text-[var(--nx-text-primary)]">
                  {detailTarget.submission
                    ? `Submit New Version (v${(detailTarget.submission.current_version ?? 1) + 1})`
                    : 'Submit Your Assignment'}
                </h4>

                <div>
                  <label className="flex items-center justify-center gap-2 px-4 py-3.5 border-2 border-dashed border-[var(--nx-border)] hover:border-[var(--nx-accent-border)] rounded-xl cursor-pointer bg-[var(--nx-elevated)] text-xs font-semibold text-[var(--nx-text-primary)] transition-colors">
                    <Upload className="w-4 h-4 text-[var(--nx-accent-text)]" />
                    <span>
                      {submitFile
                        ? `${submitFile.name} (${formatFileSize(submitFile.size)})`
                        : 'Select your submission file'}
                    </span>
                    <input
                      type="file"
                      accept={acceptExtString}
                      className="hidden"
                      onChange={(e) =>
                        handleFilePick(e.target.files?.[0] || null)
                      }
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
                    Comments / Notes for Teacher (optional)
                  </label>
                  <textarea
                    rows={3}
                    value={submitNotes}
                    onChange={(e) => setSubmitNotes(e.target.value)}
                    placeholder="Add implementation notes, dependencies, or clarification..."
                    className="nx-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="nx-btn nx-btn-primary px-4 py-2.5 text-sm"
                  >
                    {submitting
                      ? 'Uploading & Submitting...'
                      : detailTarget.submission
                        ? 'Submit Resubmission'
                        : 'Submit Assignment'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-3 bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl text-xs text-[var(--nx-text-secondary)]">
                {detailTarget.status === 'closed'
                  ? 'Submissions are closed for this assignment.'
                  : detailTarget.submission?.status === 'evaluated'
                    ? 'This assignment has been evaluated. Resubmission requires teacher reopening.'
                    : 'Submissions are locked for this assignment.'}
              </div>
            )}

            {/* Version History */}
            {detailTarget.submission?.versions &&
              detailTarget.submission.versions.length > 0 && (
                <div className="border-t border-[var(--nx-border)] pt-4 space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--nx-text-secondary)] flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5" />
                    Submission History ({detailTarget.submission.versions.length}{' '}
                    version
                    {detailTarget.submission.versions.length > 1 ? 's' : ''})
                  </h4>
                  <div className="space-y-2">
                    {detailTarget.submission.versions.map((ver) => (
                      <div
                        key={ver.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 font-semibold text-[var(--nx-text-primary)]">
                            <span>Version {ver.version_number}</span>
                            {Boolean(ver.is_late) && (
                              <span className="px-1.5 py-0.5 bg-amber-500/15 text-[#F59E0B] rounded text-[10px]">
                                Late
                              </span>
                            )}
                            <span className="text-[var(--nx-text-secondary)] font-normal">
                              {new Date(ver.submitted_at).toLocaleString()}
                            </span>
                          </div>
                          {ver.submission_text && (
                            <p className="text-[var(--nx-text-secondary)] mt-0.5 line-clamp-2">
                              {ver.submission_text}
                            </p>
                          )}
                        </div>
                        {ver.file_url && (
                          <a
                            href={toProtectedDownloadUrl(ver.file_url, true) || '#'}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[var(--nx-card)] border border-[var(--nx-border)] hover:border-[var(--nx-accent-border)] rounded-lg text-[var(--nx-accent-text)] font-semibold shrink-0 transition-colors"
                          >
                            <Download className="w-3 h-3" />
                            {ver.original_filename || 'File'}
                          </a>
                        )}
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

export default function StudentAssignmentsPage() {
  return (
    <Suspense fallback={<Loader text="Loading assignments..." />}>
      <StudentAssignmentsContent />
    </Suspense>
  );
}
