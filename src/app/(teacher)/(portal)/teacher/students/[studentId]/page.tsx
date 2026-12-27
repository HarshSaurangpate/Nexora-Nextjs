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

const ATTENDANCE_COLORS = ['#10B981', '#F59E0B', '#F43F5E'];

const NEXORA_TOOLTIP_STYLE = {
  backgroundColor: 'var(--nx-card)',
  borderColor: 'var(--nx-border)',
  borderRadius: '0.75rem',
  color: 'var(--nx-text-primary)',
};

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
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--nx-accent-text)] hover:underline"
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
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--nx-text-secondary)] hover:text-[var(--nx-accent-text)] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Student Directory
        </Link>

        <select
          value={courseScope}
          onChange={(e) => {
            setLoading(true);
            setCourseScope(e.target.value);
          }}
          className="nx-input px-3.5 py-2 rounded-xl text-sm font-medium"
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
      <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          {avatarSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarSrc}
              alt={personal.full_name}
              className="w-16 h-16 rounded-2xl object-cover border border-[var(--nx-border)] shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-[#506375] text-white text-xl font-bold flex items-center justify-center shrink-0">
              {getInitials(personal.full_name)}
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">
                {personal.full_name}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[var(--nx-text-primary)] font-mono text-xs font-bold">
                ID #{personal.id}
              </span>
              {registration.is_email_verified ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-[#10B981] border border-emerald-500/30 text-xs font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" /> Active
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-[#F59E0B] border border-amber-500/30 text-xs font-semibold">
                  <Clock className="w-3.5 h-3.5" /> Pending Verification
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--nx-text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="w-4 h-4 text-[var(--nx-accent-text)]" />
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
                  className="px-2.5 py-0.5 rounded-full bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)] border border-[var(--nx-pill-border)] text-xs font-semibold"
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
        <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
          <p className="text-xs font-medium text-[var(--nx-text-secondary)] uppercase">
            Total Assignments
          </p>
          <p className="text-2xl font-bold text-[var(--nx-text-primary)] mt-1">
            {academic_summary.total_assignments}
          </p>
          <p className="text-xs text-[var(--nx-text-secondary)] mt-0.5">
            {academic_summary.submitted_assignments} submitted •{' '}
            {academic_summary.pending_assignments} pending
          </p>
        </div>

        <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
          <p className="text-xs font-medium text-[var(--nx-text-secondary)] uppercase">
            Submission Rate
          </p>
          <p className="text-2xl font-bold text-[var(--nx-accent-text)] mt-1">
            {academic_summary.submission_rate !== null
              ? `${academic_summary.submission_rate}%`
              : '—'}
          </p>
          <p className="text-xs text-[var(--nx-text-secondary)] mt-0.5">
            {academic_summary.avg_assignment_percentage !== null
              ? `Avg Grade: ${academic_summary.avg_assignment_percentage}%`
              : `${academic_summary.evaluated_assignments} evaluated`}
          </p>
        </div>

        <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
          <p className="text-xs font-medium text-[var(--nx-text-secondary)] uppercase">
            Average Quiz Score
          </p>
          <p className="text-2xl font-bold text-[var(--nx-accent-text)] mt-1">
            {combinedQuizAvg !== null ? `${combinedQuizAvg}%` : '—'}
          </p>
          <p className="text-xs text-[var(--nx-text-secondary)] mt-0.5">
            {academic_summary.completed_quizzes} course •{' '}
            {academic_summary.qb_completed_quizzes} QB quizzes
          </p>
        </div>

        <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
          <p className="text-xs font-medium text-[var(--nx-text-secondary)] uppercase">
            Attendance Rate
          </p>
          <p className="text-2xl font-bold text-[#10B981] mt-1">
            {academic_summary.attendance_percentage !== null
              ? `${academic_summary.attendance_percentage}%`
              : '—'}
          </p>
          <p className="text-xs text-[var(--nx-text-secondary)] mt-0.5">
            {academic_summary.attendance_total} recorded classes
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-2 flex flex-wrap gap-1.5">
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
                ? 'bg-[#506375] text-white'
                : 'text-[var(--nx-text-secondary)] hover:bg-[var(--nx-elevated)] hover:text-[var(--nx-text-primary)]'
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
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-5 space-y-4">
              <h2 className="text-base font-bold text-[var(--nx-text-primary)]">
                Course Progress & Academic Breakdown
              </h2>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl">
                  <span className="text-[var(--nx-text-secondary)]">Evaluated Assignments</span>
                  <p className="text-lg font-bold text-[#10B981]">
                    {academic_summary.evaluated_assignments}
                  </p>
                </div>
                <div className="p-3 bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl">
                  <span className="text-[var(--nx-text-secondary)]">Incomplete / Resubmit</span>
                  <p className="text-lg font-bold text-[#F59E0B]">
                    {academic_summary.incomplete_assignments}
                  </p>
                </div>
                <div className="p-3 bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl">
                  <span className="text-[var(--nx-text-secondary)]">Course Progress</span>
                  <p className="text-lg font-bold text-[var(--nx-accent-text)]">
                    {academic_summary.course_progress_percentage}%
                  </p>
                </div>
                <div className="p-3 bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl">
                  <span className="text-[var(--nx-text-secondary)]">Question Bank Quizzes</span>
                  <p className="text-lg font-bold text-[var(--nx-accent-text)]">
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
                        <span className="text-[var(--nx-text-primary)]">
                          {c.course_code} — {c.title}
                        </span>
                        <span className="text-[var(--nx-accent-text)]">
                          {c.completion_percentage}%
                        </span>
                      </div>
                      <div className="w-full bg-[var(--nx-elevated)] rounded-full h-2">
                        <div
                          className="bg-[#506375] h-2 rounded-full transition-all"
                          style={{ width: `${c.completion_percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {academic_summary.attendance_total > 0 ? (
              <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-5">
                <h2 className="text-base font-bold text-[var(--nx-text-primary)] mb-3">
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
                      <Tooltip contentStyle={NEXORA_TOOLTIP_STYLE} />
                      <Legend wrapperStyle={{ fontSize: '12px', color: '#AAB8C6' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : (
              <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-5 flex items-center justify-center">
                <EmptyState
                  icon={CalendarCheck}
                  title="No Attendance Marked Yet"
                  description="Attendance distribution chart will appear here once classes are marked."
                />
              </div>
            )}
          </div>

          {courseChartData.length > 0 && (
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-5">
              <h2 className="text-base font-bold text-[var(--nx-text-primary)] mb-4">
                Performance Comparison Across Enrolled Courses (%)
              </h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={courseChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--nx-chart-grid)" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#AAB8C6' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#AAB8C6' }} />
                    <Tooltip contentStyle={NEXORA_TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: '12px', color: '#AAB8C6' }} />
                    <Bar dataKey="Assignments" fill="var(--nx-chart-primary)" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="QuizAvg" fill="var(--nx-chart-secondary)" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Attendance" fill="#10B981" radius={[6, 6, 0, 0]} />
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
          <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-bold text-[var(--nx-text-primary)]">
              Personal Information
            </h2>
            <dl className="divide-y divide-[var(--nx-border)] text-sm">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[var(--nx-text-secondary)]">Full Name</dt>
                <dd className="font-semibold text-[var(--nx-text-primary)]">
                  {personal.full_name}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[var(--nx-text-secondary)]">Student ID</dt>
                <dd className="font-mono font-semibold text-[var(--nx-text-primary)]">
                  #{personal.id}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[var(--nx-text-secondary)]">Email Address</dt>
                <dd className="font-semibold text-[var(--nx-text-primary)]">
                  {personal.email}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[var(--nx-text-secondary)]">Account Role</dt>
                <dd className="capitalize font-semibold text-[var(--nx-text-primary)]">
                  {personal.role}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[var(--nx-text-secondary)]">Phone Number</dt>
                <dd className="text-[var(--nx-text-secondary)]">Not collected in system</dd>
              </div>
            </dl>
          </div>

          <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-bold text-[var(--nx-text-primary)]">
              Registration & Account Status
            </h2>
            <dl className="divide-y divide-[var(--nx-border)] text-sm">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[var(--nx-text-secondary)]">Account Status</dt>
                <dd className="font-semibold text-[#10B981]">
                  {registration.account_status}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[var(--nx-text-secondary)]">Email Verification</dt>
                <dd className="font-semibold text-[var(--nx-text-primary)]">
                  {registration.is_email_verified ? 'Verified' : 'Not Verified'}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[var(--nx-text-secondary)]">Registration Method</dt>
                <dd className="font-semibold text-[var(--nx-text-primary)]">
                  {registration.registration_method}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[var(--nx-text-secondary)]">Registration Date</dt>
                <dd className="font-semibold text-[var(--nx-text-primary)]">
                  {new Date(registration.registered_at).toLocaleString()}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[var(--nx-text-secondary)]">Last Updated</dt>
                <dd className="font-semibold text-[var(--nx-text-primary)]">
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
              className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2.5 py-0.5 rounded-full bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)] border border-[var(--nx-pill-border)] text-xs font-bold">
                      {c.course_code}
                    </span>
                    {c.category && (
                      <span className="text-xs text-[var(--nx-text-secondary)]">
                        {c.category}
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-[var(--nx-text-primary)]">
                    {c.title}
                  </h3>
                  <p className="text-xs text-[var(--nx-text-secondary)] mt-0.5">
                    Enrolled on {new Date(c.enrolled_at).toLocaleString()}
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-[#10B981] border border-emerald-500/30 text-xs font-semibold">
                  Active
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl p-2.5">
                  <p className="text-[var(--nx-text-secondary)]">Assignments</p>
                  <p className="font-bold text-[var(--nx-text-primary)] text-sm">
                    {c.submitted_assignments}/{c.total_assignments}
                  </p>
                </div>
                <div className="bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl p-2.5">
                  <p className="text-[var(--nx-text-secondary)]">Quizzes</p>
                  <p className="font-bold text-[var(--nx-text-primary)] text-sm">
                    {c.completed_quizzes}/{c.total_quizzes}
                  </p>
                </div>
                <div className="bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl p-2.5">
                  <p className="text-[var(--nx-text-secondary)]">Attendance</p>
                  <p className="font-bold text-[#10B981] text-sm">
                    {c.attendance_percentage !== null
                      ? `${c.attendance_percentage}%`
                      : 'N/A'}
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-[var(--nx-text-secondary)]">Completion Progress</span>
                  <span className="text-[var(--nx-accent-text)]">
                    {c.completion_percentage}%
                  </span>
                </div>
                <div className="w-full bg-[var(--nx-elevated)] rounded-full h-2">
                  <div
                    className="bg-[#506375] h-2 rounded-full"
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
          <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl overflow-hidden">
            <div className="md:hidden divide-y divide-[var(--nx-border)]">
              {assignments.map((a) => (
                <div key={a.assignment_id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-[var(--nx-text-primary)]">
                        {a.title}
                      </p>
                      <p className="text-xs text-[var(--nx-text-secondary)]">
                        <span className="font-semibold text-[var(--nx-accent-text)]">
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
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--nx-text-secondary)]">
                    <span>
                      {a.submitted_at
                        ? `Submitted ${new Date(a.submitted_at).toLocaleDateString()}`
                        : 'Not submitted'}
                    </span>
                    <span className="font-bold text-[var(--nx-text-primary)]">
                      {a.marks !== null
                        ? `${a.marks}/${a.max_marks}`
                        : `— / ${a.max_marks}`}
                    </span>
                  </div>
                  {(a.incomplete_reason || a.feedback) && (
                    <p className="text-xs text-[var(--nx-text-secondary)] bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-lg p-2">
                      {a.incomplete_reason || a.feedback}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--nx-elevated)] border-b border-[var(--nx-border)] text-xs font-semibold text-[var(--nx-text-secondary)] uppercase">
                    <th className="py-3.5 px-4">Assignment & Subject</th>
                    <th className="py-3.5 px-4">Course</th>
                    <th className="py-3.5 px-4">Submitted</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Marks</th>
                    <th className="py-3.5 px-4">Teacher Feedback</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--nx-border)] text-sm">
                  {assignments.map((a) => (
                    <tr key={a.assignment_id} className="hover:bg-[var(--nx-elevated)]/60">
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-[var(--nx-text-primary)]">{a.title}</p>
                        {a.subject_name && (
                          <p className="text-xs text-[var(--nx-accent-text)] font-medium">
                            {a.subject_name}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-[var(--nx-text-secondary)]">
                        {a.course_code}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--nx-text-secondary)]">
                        {a.submitted_at ? (
                          <div>
                            <div>
                              {new Date(a.submitted_at).toLocaleString()}
                            </div>
                            {a.current_version && (
                              <span className="opacity-80">
                                Version {a.current_version}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span>Not submitted</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <SubmissionStatusBadge
                          status={a.submission_status}
                          isLate={a.is_late}
                        />
                      </td>
                      <td className="py-3.5 px-4 font-bold text-[var(--nx-text-primary)]">
                        {a.marks !== null
                          ? `${a.marks}/${a.max_marks}`
                          : `— / ${a.max_marks}`}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--nx-text-secondary)] max-w-xs">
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
              <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-5">
                <h3 className="text-base font-bold text-[var(--nx-text-primary)] mb-3">
                  Recent Quiz Score Trend (%)
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={quizChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--nx-chart-grid)" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#AAB8C6' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#AAB8C6' }} />
                      <Tooltip contentStyle={NEXORA_TOOLTIP_STYLE} />
                      <Bar dataKey="Percentage" fill="var(--nx-chart-primary)" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl overflow-hidden">
              <div className="md:hidden divide-y divide-[var(--nx-border)]">
                {quizzes.map((q) => (
                  <div key={`${q.source}-${q.attempt_id}`} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-[var(--nx-text-primary)]">
                          {q.title}
                        </p>
                        <p className="text-xs text-[var(--nx-text-secondary)]">
                          <span className="font-semibold">{q.course_code}</span>
                          {q.subject_name ? ` • ${q.subject_name}` : ''}
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)] border border-[var(--nx-pill-border)] font-bold text-xs shrink-0">
                        {q.percentage}%
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--nx-text-secondary)]">
                      <span className="font-bold text-[var(--nx-text-primary)]">
                        Score: {q.obtained_score} / {q.max_score}
                      </span>
                      <span
                        className={`font-semibold ${
                          q.is_completed ? 'text-[#10B981]' : 'text-[#F59E0B]'
                        }`}
                      >
                        {q.is_completed ? 'Completed' : 'In Progress'}
                      </span>
                      <span>
                        {new Date(q.attempted_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[var(--nx-elevated)] border-b border-[var(--nx-border)] text-xs font-semibold text-[var(--nx-text-secondary)] uppercase">
                      <th className="py-3.5 px-4">Quiz Title</th>
                      <th className="py-3.5 px-4">Course & Subject</th>
                      <th className="py-3.5 px-4">Attempt Date</th>
                      <th className="py-3.5 px-4">Score</th>
                      <th className="py-3.5 px-4">Percentage</th>
                      <th className="py-3.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--nx-border)] text-sm">
                    {quizzes.map((q) => (
                      <tr
                        key={`${q.source}-${q.attempt_id}`}
                        className="hover:bg-[var(--nx-elevated)]/60"
                      >
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-[var(--nx-text-primary)]">{q.title}</p>
                          <p className="text-xs text-[var(--nx-text-secondary)] capitalize">
                            {q.source === 'question_bank'
                              ? 'Question Bank Quiz'
                              : 'Course Quiz'}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[var(--nx-text-secondary)]">
                          <div className="font-semibold text-[var(--nx-text-primary)]">{q.course_code}</div>
                          {q.subject_name && (
                            <div className="text-[var(--nx-accent-text)]">
                              {q.subject_name}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[var(--nx-text-secondary)]">
                          {new Date(q.attempted_at).toLocaleString()}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-[var(--nx-text-primary)]">
                          {q.obtained_score} / {q.max_score}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="px-2.5 py-0.5 rounded-full bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)] border border-[var(--nx-pill-border)] font-bold text-xs">
                            {q.percentage}%
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-semibold">
                          {q.is_completed ? (
                            <span className="text-[#10B981]">Completed</span>
                          ) : (
                            <span className="text-[#F59E0B]">In Progress</span>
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
                className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 rounded-full bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)] border border-[var(--nx-pill-border)] text-xs font-bold">
                    {row.course_code}
                  </span>
                  <span className="text-lg font-bold text-[#10B981]">
                    {row.attendance_percentage !== null
                      ? `${row.attendance_percentage}%`
                      : 'N/A'}
                  </span>
                </div>
                <p className="text-sm font-bold text-[var(--nx-text-primary)]">
                  {row.course_title}
                </p>
                <div className="grid grid-cols-4 gap-1 text-center text-xs pt-1">
                  <div className="bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-lg py-1.5">
                    <p className="text-[var(--nx-text-secondary)]">Total</p>
                    <p className="font-bold text-[var(--nx-text-primary)]">
                      {row.total_classes}
                    </p>
                  </div>
                  <div className="bg-emerald-500/15 border border-emerald-500/30 rounded-lg py-1.5">
                    <p className="text-[#10B981]">Present</p>
                    <p className="font-bold text-[#10B981]">{row.present}</p>
                  </div>
                  <div className="bg-amber-500/15 border border-amber-500/30 rounded-lg py-1.5">
                    <p className="text-[#F59E0B]">Late</p>
                    <p className="font-bold text-[#F59E0B]">{row.late}</p>
                  </div>
                  <div className="bg-rose-500/15 border border-rose-500/30 rounded-lg py-1.5">
                    <p className="text-[#F43F5E]">Absent</p>
                    <p className="font-bold text-[#F43F5E]">{row.absent}</p>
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
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl overflow-hidden">
              <div className="md:hidden divide-y divide-[var(--nx-border)]">
                {attendanceRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-[var(--nx-text-primary)]">
                        {new Date(rec.date).toLocaleDateString()}
                      </p>
                      <p className="text-xs text-[var(--nx-text-secondary)] truncate">
                        <strong className="text-[var(--nx-text-primary)]">{rec.course_code}</strong> — {rec.course_title}
                      </p>
                      <p className="text-[11px] text-[var(--nx-text-secondary)] mt-0.5">
                        By {rec.marked_by_name || 'Instructor'}
                      </p>
                    </div>
                    {rec.status === 'present' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-[#10B981] text-xs font-semibold shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Present
                      </span>
                    ) : rec.status === 'late' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-[#F59E0B] text-xs font-semibold shrink-0">
                        <Clock className="w-3.5 h-3.5" /> Late
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/15 text-[#F43F5E] text-xs font-semibold shrink-0">
                        <XCircle className="w-3.5 h-3.5" /> Absent
                      </span>
                    )}
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[var(--nx-elevated)] border-b border-[var(--nx-border)] text-xs font-semibold text-[var(--nx-text-secondary)] uppercase">
                      <th className="py-3.5 px-4">Date</th>
                      <th className="py-3.5 px-4">Course</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Marked By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--nx-border)] text-sm">
                    {attendanceRecords.map((rec) => (
                      <tr key={rec.id} className="hover:bg-[var(--nx-elevated)]/60">
                        <td className="py-3 px-4 font-semibold text-[var(--nx-text-primary)]">
                          {new Date(rec.date).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 text-xs text-[var(--nx-text-secondary)]">
                          <strong className="text-[var(--nx-text-primary)]">{rec.course_code}</strong> —{' '}
                          {rec.course_title}
                        </td>
                        <td className="py-3 px-4">
                          {rec.status === 'present' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-[#10B981] text-xs font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Present
                            </span>
                          ) : rec.status === 'late' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-[#F59E0B] text-xs font-semibold">
                              <Clock className="w-3.5 h-3.5" /> Late
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/15 text-[#F43F5E] text-xs font-semibold">
                              <XCircle className="w-3.5 h-3.5" /> Absent
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-[var(--nx-text-secondary)]">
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
