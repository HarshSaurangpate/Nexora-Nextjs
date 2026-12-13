'use client';

import React, { Suspense, useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { toast } from 'react-toastify';
import {
  ArrowLeft,
  Mail,
  ShieldCheck,
  Clock,
  FileText,
  Award,
  CalendarCheck,
  BookOpen,
  User,
  BarChart3,
  CheckCircle2,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { apiClient, extractErrorMessage, getFileUrl } from '@/lib/api/client';
import {
  StudentAssignmentPerformanceItem,
  StudentAttendanceDetailRecord,
  StudentAttendanceSummaryByCourse,
  StudentCompleteProfile,
  StudentQuizPerformanceItem,
} from '@/types';
import Loader from '@/components/common/Loader';
import EmptyState from '@/components/common/EmptyState';
import { SubmissionStatusBadge } from '@/components/assignments/AssignmentBadges';

type ProfileTabKey =
  | 'overview'
  | 'personal'
  | 'courses'
  | 'assignments'
  | 'quizzes'
  | 'attendance';

const ATTENDANCE_COLORS = ['#10b981', '#f59e0b', '#ef4444'];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function StudentProfileContent() {
  const params = useParams<{ studentId: string }>();
  const searchParams = useSearchParams();
  const studentId = params?.studentId;

  const initialTabParam = searchParams.get('tab') as ProfileTabKey | null;
  const initialTab: ProfileTabKey =
    initialTabParam &&
    [
      'overview',
      'personal',
      'courses',
      'assignments',
      'quizzes',
      'attendance',
    ].includes(initialTabParam)
      ? initialTabParam
      : 'overview';

  const [activeTab, setActiveTab] = useState<ProfileTabKey>(initialTab);
  const [courseScope, setCourseScope] = useState<string>(
    searchParams.get('course_id') || ''
  );

  const [profile, setProfile] = useState<StudentCompleteProfile | null>(null);
  const [assignments, setAssignments] = useState<
    StudentAssignmentPerformanceItem[]
  >([]);
  const [quizzes, setQuizzes] = useState<StudentQuizPerformanceItem[]>([]);
  const [attendanceSummary, setAttendanceSummary] = useState<
    StudentAttendanceSummaryByCourse[]
  >([]);
  const [attendanceRecords, setAttendanceRecords] = useState<
    StudentAttendanceDetailRecord[]
  >([]);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!studentId) return;
    let active = true;
    (async () => {
      try {
        const qs = courseScope ? `?course_id=${courseScope}` : '';
        const [profRes, assignRes, quizRes, attRes] = await Promise.all([
          apiClient.get<StudentCompleteProfile>(
            `/teacher/students/${studentId}${qs}`
          ),
          apiClient.get<StudentAssignmentPerformanceItem[]>(
            `/teacher/students/${studentId}/assignments${qs}`
          ),
          apiClient.get<StudentQuizPerformanceItem[]>(
            `/teacher/students/${studentId}/quizzes${qs}`
          ),
          apiClient.get<{
            by_course: StudentAttendanceSummaryByCourse[];
            records: StudentAttendanceDetailRecord[];
          }>(`/teacher/students/${studentId}/attendance${qs}`),
        ]);

        if (!active) return;

        if (profRes.success && profRes.data) {
          setProfile(profRes.data);
          setErrorMsg(null);
        }
        if (assignRes.success) setAssignments(assignRes.data || []);
        if (quizRes.success) setQuizzes(quizRes.data || []);
        if (attRes.success && attRes.data) {
          setAttendanceSummary(attRes.data.by_course || []);
          setAttendanceRecords(attRes.data.records || []);
        }
      } catch (err) {
        if (!active) return;
        const msg = extractErrorMessage(err, 'Unable to load student profile');
        setErrorMsg(msg);
        toast.error(msg);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [studentId, courseScope]);

  if (loading) return <Loader text="Loading complete student profile..." />;

  if (errorMsg || !profile) {
    return (
      <div className="space-y-4">
        <Link
          href="/teacher/students"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:underline"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Student Directory
        </Link>
        <EmptyState
          icon={AlertTriangle}
          title="Student Profile Unavailable"
          description={
            errorMsg ||
            'You are not authorized to view this student or the student does not exist.'
          }
        />
      </div>
    );
  }

  const { personal, registration, courses, academic_summary } = profile;
  const avatarSrc = getFileUrl(personal.avatar_url);

  const courseChartData = courses.map((c) => ({
    name: c.course_code,
    Assignments: c.total_assignments > 0 ? c.completion_percentage : 0,
    QuizAvg: c.avg_quiz_percentage ?? 0,
    Attendance: c.attendance_percentage ?? 0,
  }));

  const attendancePieData = [
    { name: 'Present', value: academic_summary.attendance_present },
    { name: 'Late', value: academic_summary.attendance_late },
    { name: 'Absent', value: academic_summary.attendance_absent },
  ];

  const quizChartData = quizzes
    .filter((q) => q.is_completed)
    .slice(0, 8)
    .reverse()
    .map((q) => ({
      name: q.title.length > 18 ? `${q.title.slice(0, 18)}…` : q.title,
      Percentage: q.percentage,
    }));

  const combinedQuizAvg =
    academic_summary.avg_quiz_percentage !== null
      ? academic_summary.avg_quiz_percentage
      : academic_summary.qb_avg_percentage;

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link
          href="/teacher/students"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-600"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Student Directory
        </Link>

        <select
          value={courseScope}
          onChange={(e) => {
            setLoading(true);
            setCourseScope(e.target.value);
          }}
          className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-800"
          aria-label="Filter student profile by authorized course"
        >
          <option value="">All Authorized Courses</option>
          {courses.map((c) => (
            <option key={c.course_id} value={c.course_id}>
              {c.course_code} — {c.title}
            </option>
          ))}
        </select>
      </div>

      {/* Student Profile Header Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          {avatarSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarSrc}
              alt={personal.full_name}
              className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-indigo-600 text-white text-xl font-bold flex items-center justify-center shrink-0">
              {getInitials(personal.full_name)}
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold text-slate-900">
                {personal.full_name}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono text-xs font-bold">
                ID #{personal.id}
              </span>
              {registration.is_email_verified ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" /> Active
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-xs font-semibold">
                  <Clock className="w-3.5 h-3.5" /> Pending Verification
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="w-4 h-4 text-slate-400" />
                {personal.email}
              </span>
              <span>
                Registered{' '}
                {new Date(registration.registered_at).toLocaleDateString()}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {courses.map((c) => (
                <span
                  key={c.course_id}
                  title={c.title}
                  className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold"
                >
                  {c.course_code}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 uppercase">
            Total Assignments
          </p>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            {academic_summary.total_assignments}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {academic_summary.submitted_assignments} submitted •{' '}
            {academic_summary.pending_assignments} pending
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 uppercase">
            Submission Rate
          </p>
          <p className="text-2xl font-bold text-indigo-600 mt-1">
            {academic_summary.submission_rate !== null
              ? `${academic_summary.submission_rate}%`
              : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {academic_summary.avg_assignment_percentage !== null
              ? `Avg Grade: ${academic_summary.avg_assignment_percentage}%`
              : `${academic_summary.evaluated_assignments} evaluated`}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 uppercase">
            Average Quiz Score
          </p>
          <p className="text-2xl font-bold text-purple-600 mt-1">
            {combinedQuizAvg !== null ? `${combinedQuizAvg}%` : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {academic_summary.completed_quizzes} course •{' '}
            {academic_summary.qb_completed_quizzes} QB quizzes
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 uppercase">
            Attendance Rate
          </p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">
            {academic_summary.attendance_percentage !== null
              ? `${academic_summary.attendance_percentage}%`
              : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {academic_summary.attendance_total} recorded classes
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white border border-slate-200 rounded-2xl p-2 flex flex-wrap gap-1.5">
        {(
          [
            ['overview', 'Overview', BarChart3],
            ['personal', 'Personal Information', User],
            ['courses', `Courses (${courses.length})`, BookOpen],
            ['assignments', `Assignments (${assignments.length})`, FileText],
            ['quizzes', `Quiz Performance (${quizzes.length})`, Award],
            ['attendance', 'Attendance', CalendarCheck],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
              activeTab === key
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Overview */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <h2 className="text-base font-bold text-slate-900">
                Course Progress & Academic Breakdown
              </h2>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-xl">
                  <span className="text-slate-500">Evaluated Assignments</span>
                  <p className="text-lg font-bold text-emerald-600">
                    {academic_summary.evaluated_assignments}
                  </p>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl">
                  <span className="text-slate-500">Incomplete / Resubmit</span>
                  <p className="text-lg font-bold text-amber-600">
                    {academic_summary.incomplete_assignments}
                  </p>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl">
                  <span className="text-slate-500">Course Progress</span>
                  <p className="text-lg font-bold text-indigo-600">
                    {academic_summary.course_progress_percentage}%
                  </p>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl">
                  <span className="text-slate-500">Question Bank Quizzes</span>
                  <p className="text-lg font-bold text-purple-600">
                    {academic_summary.qb_completed_quizzes}
                    {academic_summary.qb_avg_percentage !== null
                      ? ` (${academic_summary.qb_avg_percentage}%)`
                      : ''}
                  </p>
                </div>
              </div>

              {courses.length > 0 && (
                <div className="space-y-3 pt-2">
                  {courses.map((c) => (
                    <div key={c.course_id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-slate-800">
                          {c.course_code} — {c.title}
                        </span>
                        <span className="text-indigo-600">
                          {c.completion_percentage}%
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2">
                        <div
                          className="bg-indigo-600 h-2 rounded-full transition-all"
                          style={{ width: `${c.completion_percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {academic_summary.attendance_total > 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-5">
                <h2 className="text-base font-bold text-slate-900 mb-3">
                  Attendance Breakdown ({academic_summary.attendance_percentage}%)
                </h2>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={attendancePieData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={50}
                        outerRadius={80}
                        paddingAngle={3}
                      >
                        {attendancePieData.map((_, idx) => (
                          <Cell
                            key={idx}
                            fill={
                              ATTENDANCE_COLORS[idx % ATTENDANCE_COLORS.length]
                            }
                          />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl p-5 flex items-center justify-center">
                <EmptyState
                  icon={CalendarCheck}
                  title="No Attendance Marked Yet"
                  description="Attendance distribution chart will appear here once classes are marked."
                />
              </div>
            )}
          </div>

          {courseChartData.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <h2 className="text-base font-bold text-slate-900 mb-4">
                Performance Comparison Across Enrolled Courses (%)
              </h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={courseChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="Assignments" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="QuizAvg" fill="#9333ea" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Attendance" fill="#10b981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Personal & Registration Information */}
      {activeTab === 'personal' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              Personal Information
            </h2>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Full Name</dt>
                <dd className="font-semibold text-slate-900">
                  {personal.full_name}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Student ID</dt>
                <dd className="font-mono font-semibold text-slate-900">
                  #{personal.id}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Email Address</dt>
                <dd className="font-semibold text-slate-900">
                  {personal.email}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Account Role</dt>
                <dd className="capitalize font-semibold text-slate-900">
                  {personal.role}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Phone Number</dt>
                <dd className="text-slate-400">Not collected in system</dd>
              </div>
            </dl>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              Registration & Account Status
            </h2>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Account Status</dt>
                <dd className="font-semibold text-emerald-700">
                  {registration.account_status}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Email Verification</dt>
                <dd className="font-semibold text-slate-900">
                  {registration.is_email_verified ? 'Verified' : 'Not Verified'}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Registration Method</dt>
                <dd className="font-semibold text-slate-900">
                  {registration.registration_method}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Registration Date</dt>
                <dd className="font-semibold text-slate-900">
                  {new Date(registration.registered_at).toLocaleString()}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Last Updated</dt>
                <dd className="font-semibold text-slate-900">
                  {registration.updated_at
                    ? new Date(registration.updated_at).toLocaleString()
                    : '—'}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {/* Tab 3: Courses */}
      {activeTab === 'courses' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {courses.map((c) => (
            <div
              key={c.course_id}
              className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold">
                      {c.course_code}
                    </span>
                    {c.category && (
                      <span className="text-xs text-slate-500">
                        {c.category}
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {c.title}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Enrolled on {new Date(c.enrolled_at).toLocaleString()}
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                  Active
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="bg-slate-50 rounded-xl p-2.5">
                  <p className="text-slate-500">Assignments</p>
                  <p className="font-bold text-slate-900 text-sm">
                    {c.submitted_assignments}/{c.total_assignments}
                  </p>
                </div>
                <div className="bg-slate-50 rounded-xl p-2.5">
                  <p className="text-slate-500">Quizzes</p>
                  <p className="font-bold text-slate-900 text-sm">
                    {c.completed_quizzes}/{c.total_quizzes}
                  </p>
                </div>
                <div className="bg-slate-50 rounded-xl p-2.5">
                  <p className="text-slate-500">Attendance</p>
                  <p className="font-bold text-emerald-600 text-sm">
                    {c.attendance_percentage !== null
                      ? `${c.attendance_percentage}%`
                      : 'N/A'}
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-slate-600">Completion Progress</span>
                  <span className="text-indigo-600">
                    {c.completion_percentage}%
                  </span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2">
                  <div
                    className="bg-indigo-600 h-2 rounded-full"
                    style={{ width: `${c.completion_percentage}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 4: Assignments */}
      {activeTab === 'assignments' && (
        assignments.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No Assignments in Scope"
            description="Published assignments for this student's enrolled courses will appear here."
          />
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="md:hidden divide-y divide-slate-100">
              {assignments.map((a) => (
                <div key={a.assignment_id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-slate-900">
                        {a.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        <span className="font-semibold text-indigo-600">
                          {a.course_code}
                        </span>
                        {a.subject_name ? ` • ${a.subject_name}` : ''}
                      </p>
                    </div>
                    <SubmissionStatusBadge
                      status={a.submission_status}
                      isLate={a.is_late}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                    <span>
                      {a.submitted_at
                        ? `Submitted ${new Date(a.submitted_at).toLocaleDateString()}`
                        : 'Not submitted'}
                    </span>
                    <span className="font-bold text-slate-900">
                      {a.marks !== null
                        ? `${a.marks}/${a.max_marks}`
                        : `— / ${a.max_marks}`}
                    </span>
                  </div>
                  {(a.incomplete_reason || a.feedback) && (
                    <p className="text-xs text-slate-600 bg-slate-50 rounded-lg p-2">
                      {a.incomplete_reason || a.feedback}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                    <th className="py-3.5 px-4">Assignment & Subject</th>
                    <th className="py-3.5 px-4">Course</th>
                    <th className="py-3.5 px-4">Submitted</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Marks</th>
                    <th className="py-3.5 px-4">Teacher Feedback</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {assignments.map((a) => (
                    <tr key={a.assignment_id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-900">{a.title}</p>
                        {a.subject_name && (
                          <p className="text-xs text-indigo-600 font-medium">
                            {a.subject_name}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-slate-600">
                        {a.course_code}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        {a.submitted_at ? (
                          <div>
                            <div>
                              {new Date(a.submitted_at).toLocaleString()}
                            </div>
                            {a.current_version && (
                              <span className="text-slate-400">
                                Version {a.current_version}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">Not submitted</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <SubmissionStatusBadge
                          status={a.submission_status}
                          isLate={a.is_late}
                        />
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-800">
                        {a.marks !== null
                          ? `${a.marks}/${a.max_marks}`
                          : `— / ${a.max_marks}`}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs">
                        {a.incomplete_reason || a.feedback || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {/* Tab 5: Quiz Performance */}
      {activeTab === 'quizzes' && (
        quizzes.length === 0 ? (
          <EmptyState
            icon={Award}
            title="No Quiz Attempts Found"
            description="Completed course quizzes and Question Bank quizzes for this student will appear here."
          />
        ) : (
          <div className="space-y-6">
            {quizChartData.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-2xl p-5">
                <h3 className="text-base font-bold text-slate-900 mb-3">
                  Recent Quiz Score Trend (%)
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={quizChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="Percentage" fill="#7c3aed" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
              <div className="md:hidden divide-y divide-slate-100">
                {quizzes.map((q) => (
                  <div key={`${q.source}-${q.attempt_id}`} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-slate-900">
                          {q.title}
                        </p>
                        <p className="text-xs text-slate-500">
                          <span className="font-semibold">{q.course_code}</span>
                          {q.subject_name ? ` • ${q.subject_name}` : ''}
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 font-bold text-xs shrink-0">
                        {q.percentage}%
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <span className="font-bold text-slate-900">
                        Score: {q.obtained_score} / {q.max_score}
                      </span>
                      <span
                        className={`font-semibold ${
                          q.is_completed ? 'text-emerald-600' : 'text-amber-600'
                        }`}
                      >
                        {q.is_completed ? 'Completed' : 'In Progress'}
                      </span>
                      <span className="text-slate-400">
                        {new Date(q.attempted_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                      <th className="py-3.5 px-4">Quiz Title</th>
                      <th className="py-3.5 px-4">Course & Subject</th>
                      <th className="py-3.5 px-4">Attempt Date</th>
                      <th className="py-3.5 px-4">Score</th>
                      <th className="py-3.5 px-4">Percentage</th>
                      <th className="py-3.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {quizzes.map((q) => (
                      <tr
                        key={`${q.source}-${q.attempt_id}`}
                        className="hover:bg-slate-50"
                      >
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-slate-900">{q.title}</p>
                          <p className="text-xs text-slate-400 capitalize">
                            {q.source === 'question_bank'
                              ? 'Question Bank Quiz'
                              : 'Course Quiz'}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">
                          <div className="font-semibold">{q.course_code}</div>
                          {q.subject_name && (
                            <div className="text-indigo-600">
                              {q.subject_name}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">
                          {new Date(q.attempted_at).toLocaleString()}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-900">
                          {q.obtained_score} / {q.max_score}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 font-bold text-xs">
                            {q.percentage}%
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-semibold">
                          {q.is_completed ? (
                            <span className="text-emerald-600">Completed</span>
                          ) : (
                            <span className="text-amber-600">In Progress</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      )}

      {/* Tab 6: Attendance */}
      {activeTab === 'attendance' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {attendanceSummary.map((row) => (
              <div
                key={row.course_id}
                className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold">
                    {row.course_code}
                  </span>
                  <span className="text-lg font-bold text-emerald-600">
                    {row.attendance_percentage !== null
                      ? `${row.attendance_percentage}%`
                      : 'N/A'}
                  </span>
                </div>
                <p className="text-sm font-bold text-slate-900">
                  {row.course_title}
                </p>
                <div className="grid grid-cols-4 gap-1 text-center text-xs pt-1">
                  <div className="bg-slate-50 rounded-lg py-1.5">
                    <p className="text-slate-400">Total</p>
                    <p className="font-bold text-slate-900">
                      {row.total_classes}
                    </p>
                  </div>
                  <div className="bg-emerald-50 rounded-lg py-1.5">
                    <p className="text-emerald-700">Present</p>
                    <p className="font-bold text-emerald-700">{row.present}</p>
                  </div>
                  <div className="bg-amber-50 rounded-lg py-1.5">
                    <p className="text-amber-700">Late</p>
                    <p className="font-bold text-amber-700">{row.late}</p>
                  </div>
                  <div className="bg-rose-50 rounded-lg py-1.5">
                    <p className="text-rose-700">Absent</p>
                    <p className="font-bold text-rose-700">{row.absent}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {attendanceRecords.length === 0 ? (
            <EmptyState
              icon={CalendarCheck}
              title="No Attendance Records Found"
              description="Individual class attendance records for this student will appear here once marked."
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
              <div className="md:hidden divide-y divide-slate-100">
                {attendanceRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-900">
                        {new Date(rec.date).toLocaleDateString()}
                      </p>
                      <p className="text-xs text-slate-600 truncate">
                        <strong>{rec.course_code}</strong> — {rec.course_title}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        By {rec.marked_by_name || 'Instructor'}
                      </p>
                    </div>
                    {rec.status === 'present' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Present
                      </span>
                    ) : rec.status === 'late' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 text-xs font-semibold shrink-0">
                        <Clock className="w-3.5 h-3.5" /> Late
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 text-xs font-semibold shrink-0">
                        <XCircle className="w-3.5 h-3.5" /> Absent
                      </span>
                    )}
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                      <th className="py-3.5 px-4">Date</th>
                      <th className="py-3.5 px-4">Course</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Marked By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {attendanceRecords.map((rec) => (
                      <tr key={rec.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {new Date(rec.date).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          <strong>{rec.course_code}</strong> —{' '}
                          {rec.course_title}
                        </td>
                        <td className="py-3 px-4">
                          {rec.status === 'present' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Present
                            </span>
                          ) : rec.status === 'late' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 text-xs font-semibold">
                              <Clock className="w-3.5 h-3.5" /> Late
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 text-xs font-semibold">
                              <XCircle className="w-3.5 h-3.5" /> Absent
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500">
                          {rec.marked_by_name || 'Instructor'}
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
    </div>
  );
}

export default function TeacherStudentProfilePage() {
  return (
    <Suspense fallback={<Loader text="Loading student profile..." />}>
      <StudentProfileContent />
    </Suspense>
  );
}
