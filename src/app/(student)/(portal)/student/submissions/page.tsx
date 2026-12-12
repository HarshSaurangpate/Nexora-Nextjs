'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { toast } from 'react-toastify';
import {
  FileCheck,
  Award,
  Download,
  AlertTriangle,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import { useAuth } from '@/contexts/AuthContext';
import { AssignmentSubmission, Course, SubjectAssignmentSummary } from '@/types';
import Loader from '@/components/common/Loader';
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
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [loading, setLoading] = useState(true);

  const [courseFilter, setCourseFilter] = useState(
    selectedCourse?.id ? String(selectedCourse.id) : ''
  );
  const [subjectFilter, setSubjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<Course[]>('/courses/enrolled');
        if (!active) return;
        const list = res.data || [];
        setCourses(list);
        if (!courseFilter && list.length > 0 && selectedCourse?.id) {
          setCourseFilter(String(selectedCourse.id));
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedCourse?.id, courseFilter]);

  useEffect(() => {
    if (!courseFilter) return;
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<{
          course: Course;
          subjects: SubjectAssignmentSummary[];
        }>(`/courses/${courseFilter}/subjects`);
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
  }, [courseFilter]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const params = new URLSearchParams();
        if (courseFilter) params.append('course_id', courseFilter);
        if (subjectFilter) params.append('module_id', subjectFilter);
        if (statusFilter) params.append('status', statusFilter);
        const res = await apiClient.get<AssignmentSubmission[]>(
          `/student/submissions?${params.toString()}`
        );
        if (active && res.success) setSubmissions(res.data || []);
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
  }, [courseFilter, subjectFilter, statusFilter]);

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

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">My Submissions</h1>
        <p className="text-sm text-slate-500 mt-1">
          Track submitted assignment versions, marks, teacher feedback, and resubmit work when requested.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
          <select
            value={courseFilter}
            onChange={(e) => {
              const val = e.target.value;
              if (!val) setSubjects([]);
              setLoading(true);
              setCourseFilter(val);
              setSubjectFilter('');
            }}
            className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800"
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
            className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800"
            aria-label="Filter submissions by subject"
          >
            <option value="">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                Module {s.module_number}: {s.title}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800"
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
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 uppercase">
            Total Submissions
          </p>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            {submissions.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 uppercase">
            Pending Review
          </p>
          <p className="text-2xl font-bold text-indigo-600 mt-1">
            {
              submissions.filter(
                (s) =>
                  s.status === 'submitted' || s.status === 'under_evaluation'
              ).length
            }
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 uppercase">
            Evaluated
          </p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">
            {evaluatedSubs.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 uppercase">
            Average Score
          </p>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            {avgPct !== null ? `${avgPct}%` : '—'}
          </p>
        </div>
      </div>

      {loading ? (
        <Loader text="Loading your submissions..." />
      ) : submissions.length === 0 ? (
        <EmptyState
          icon={FileCheck}
          title="No Submissions Found"
          description="Assignments you submit across your course subjects will appear here with grades and feedback."
          action={
            <Link
              href="/student/assignments"
              className="px-4 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-xl"
            >
              Browse Subject Assignments
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {submissions.map((s) => (
            <div
              key={s.id}
              className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:shadow-sm transition-shadow"
            >
              <div className="space-y-2 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <SubmissionStatusBadge
                    status={s.status}
                    isLate={s.is_late}
                  />
                  {s.subject_name && (
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold">
                      {s.subject_name}
                    </span>
                  )}
                  <span className="text-xs text-slate-500">
                    {s.course_code ? `${s.course_code} • ` : ''}
                    {s.course_title}
                  </span>
                </div>

                <h3 className="text-lg font-bold text-slate-900">
                  {s.assignment_title}
                </h3>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    Submitted {new Date(s.submitted_at).toLocaleString()} (v
                    {s.current_version ?? 1})
                  </span>
                  {s.original_filename && (
                    <span>
                      File: <strong>{s.original_filename}</strong>{' '}
                      {formatFileSize(s.file_size)}
                    </span>
                  )}
                </div>

                {(s.status === 'incomplete' ||
                  s.status === 'needs_resubmission') &&
                  (s.incomplete_reason || s.feedback) && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                      <span>{s.incomplete_reason || s.feedback}</span>
                    </div>
                  )}

                {s.status === 'evaluated' && s.feedback && (
                  <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                    <strong className="text-slate-800">Teacher Feedback:</strong>{' '}
                    {s.feedback}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {s.marks !== null && s.marks !== undefined && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-sm font-bold text-emerald-700">
                    <Award className="w-4 h-4" />
                    {s.marks}/{s.max_marks ?? 100}
                  </span>
                )}

                {s.file_url && (
                  <a
                    href={toProtectedDownloadUrl(s.file_url, true) || '#'}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl"
                  >
                    <Download className="w-3.5 h-3.5" /> Download My File
                  </a>
                )}

                <Link
                  href={`/student/assignments?assignment_id=${s.assignment_id}&course_id=${s.course_id || ''}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl"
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
  );
}
