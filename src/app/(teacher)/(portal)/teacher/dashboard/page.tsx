'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'react-toastify';
import {
  BookOpen,
  Users,
  FileText,
  Clock,
  ClipboardList,
  Activity,
  ArrowRight,
  ArrowLeftRight,
  CalendarCheck,
  TrendingUp,
  Calendar,
  MessageCircle,
  Layers,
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
import { useAuth } from '@/contexts/AuthContext';
import { apiClient, extractErrorMessage, getFileUrl } from '@/lib/api/client';
import Loader from '@/components/common/Loader';

const PIE_COLORS = ['#10B981', '#F59E0B', '#F43F5E'];

const NEXORA_TOOLTIP_STYLE = {
  backgroundColor: 'var(--nx-card)',
  borderColor: 'var(--nx-border)',
  borderRadius: '0.75rem',
  color: 'var(--nx-text-primary)',
};

interface CourseTeacherDashboardData {
  course: {
    id: number;
    title: string;
    course_code: string;
    category: string | null;
    description: string | null;
    thumbnail_url: string | null;
    teacher_id: number;
  };
  stats: {
    total_courses: number;
    total_students: number;
    total_assignments: number;
    pending_submissions: number;
    evaluated_submissions: number;
    upcoming_quizzes: number;
    total_quizzes: number;
    total_modules: number;
    total_materials: number;
    attendance_rate: number;
    attendance_records: number;
    course_progress: number;
  };
  attendance_stats: {
    total: number;
    present: number;
    late: number;
    absent: number;
    rate: number;
  };
  attendance_chart: Array<{ name: string; value: number }>;
  course_progress: {
    total_modules: number;
    total_assignments: number;
    evaluated_submissions: number;
    total_submitted: number;
    total_expected_submissions: number;
    completion_percentage: number;
  };
  enrollment_stats: Array<{
    id: number;
    full_name: string;
    email: string;
    enrolled_at: string;
  }>;
  submission_stats: Array<{ title: string; pending: number; evaluated: number }>;
  course_performance: Array<{
    title: string;
    kind: string;
    avg_quiz_score: number;
    avg_assignment_score: number;
  }>;
  recent_activities: Array<{ type: string; description: string; time: string }>;
  upcoming_events: Array<{
    kind: string;
    id: number;
    title: string;
    event_time: string | null;
    meta: string;
  }>;
}

export default function TeacherDashboardPage() {
  const { selectedCourse, clearSelectedCourse } = useAuth();
  const router = useRouter();

  const [data, setData] = useState<CourseTeacherDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!selectedCourse) {
      router.replace('/teacher/select-course');
      return;
    }

    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<CourseTeacherDashboardData>(
          `/teacher/courses/${selectedCourse.id}/dashboard`
        );
        if (active && res.success && res.data) {
          setData(res.data);
        }
      } catch (err) {
        if (!active) return;
        const msg = extractErrorMessage(
          err,
          'Failed to load course dashboard'
        );
        const axiosStatus = (err as { response?: { status?: number } })
          ?.response?.status;
        if (axiosStatus === 403 || axiosStatus === 404) {
          clearSelectedCourse();
          router.replace('/teacher/select-course');
        } else {
          toast.error(msg);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [selectedCourse, clearSelectedCourse, router]);

  if (!selectedCourse) {
    return <Loader text="Redirecting to course selection..." />;
  }

  if (loading) return <Loader text="Loading course dashboard..." />;

  const course = data?.course ?? selectedCourse;
  const stats = data?.stats;
  const attStats = data?.attendance_stats;
  const attendanceChart = (data?.attendance_chart || []).filter(
    (d) => d.value > 0
  );
  const enrollmentStats = data?.enrollment_stats || [];
  const submissionStats = data?.submission_stats || [];
  const coursePerformance = data?.course_performance || [];
  const recentActivities = data?.recent_activities || [];
  const upcomingEvents = data?.upcoming_events || [];

  const statCards = [
    {
      label: 'Total Students',
      value: stats?.total_students ?? 0,
      sub: 'Enrolled learners',
      icon: Users,
      color: 'bg-[var(--nx-accent-soft)] text-[var(--nx-accent-text)]',
      to: `/teacher/courses/${course.id}`,
    },
    {
      label: 'Total Assignments',
      value: stats?.total_assignments ?? 0,
      sub: 'Coursework tasks',
      icon: FileText,
      color: 'bg-emerald-500/15 text-[#10B981]',
      to: '/teacher/assignments',
    },
    {
      label: 'Pending Submissions',
      value: stats?.pending_submissions ?? 0,
      sub: `${stats?.evaluated_submissions ?? 0} evaluated`,
      icon: Clock,
      color: 'bg-amber-500/15 text-[#F59E0B]',
      to: '/teacher/submissions',
    },
    {
      label: 'Upcoming Quizzes',
      value: stats?.upcoming_quizzes ?? 0,
      sub: `${stats?.total_quizzes ?? 0} total quizzes`,
      icon: ClipboardList,
      color: 'bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)]',
      to: '/teacher/quizzes',
    },
    {
      label: 'Attendance Rate',
      value: `${stats?.attendance_rate ?? 0}%`,
      sub: `${stats?.attendance_records ?? 0} marked records`,
      icon: CalendarCheck,
      color: 'bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)]',
      to: '/teacher/attendance',
    },
    {
      label: 'Course Progress',
      value: `${stats?.course_progress ?? 0}%`,
      sub: `${stats?.total_modules ?? 0} modules • ${stats?.total_materials ?? 0} materials`,
      icon: TrendingUp,
      color: 'bg-teal-500/15 text-teal-300',
      to: `/teacher/courses/${course.id}`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">
            Teacher Dashboard
          </h1>
          <p className="text-sm text-[var(--nx-text-secondary)] mt-0.5">
            Real-time analytics and management for{' '}
            <span className="font-semibold text-[var(--nx-accent-text)]">
              {course.course_code}
            </span>{' '}
            — {course.title}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/teacher/select-course"
            className="nx-btn nx-btn-secondary px-3.5 py-2 text-xs"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            Switch Course
          </Link>
          <Link
            href="/teacher/chat"
            className="px-3.5 py-2 bg-[var(--nx-accent-soft)] hover:bg-[var(--nx-accent-soft-hover)] border border-[var(--nx-accent-border)] text-[var(--nx-accent-text)] text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            Course Chat
          </Link>
          <Link
            href={`/teacher/courses/${course.id}`}
            className="nx-btn nx-btn-primary px-4 py-2 text-xs"
          >
            <Layers className="w-3.5 h-3.5" />
            Modules & Roster
          </Link>
        </div>
      </div>

      {/* Selected Course Context Banner */}
      <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-pill-border)] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-xl bg-white/95 border border-[var(--nx-border)] overflow-hidden flex items-center justify-center shrink-0 p-1.5">
            {course.thumbnail_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={getFileUrl(course.thumbnail_url) || ''}
                alt={course.course_code}
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <BookOpen className="w-7 h-7 text-[var(--nx-accent-text)]" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-lg bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)] border border-[var(--nx-pill-border)] text-xs font-bold">
                {course.course_code}
              </span>
              {course.category && (
                <span className="px-2.5 py-0.5 rounded-lg bg-[var(--nx-elevated)] text-[var(--nx-text-secondary)] border border-[var(--nx-border)] text-xs font-medium">
                  {course.category}
                </span>
              )}
              <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/15 text-[#10B981] border border-emerald-500/30 text-xs font-semibold">
                Assigned Course
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-[var(--nx-text-primary)] mt-1">
              {course.title}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-3 self-start md:self-center">
          <div className="text-right hidden sm:block">
            <p className="text-[11px] uppercase tracking-wider text-[var(--nx-text-secondary)] font-semibold">
              Attendance Breakdown
            </p>
            <p className="text-xs text-[var(--nx-text-secondary)] mt-0.5">
              Present: <strong className="text-[#10B981]">{attStats?.present ?? 0}</strong> · Late:{' '}
              <strong className="text-[#F59E0B]">{attStats?.late ?? 0}</strong> · Absent:{' '}
              <strong className="text-[#F43F5E]">{attStats?.absent ?? 0}</strong>
            </p>
          </div>
        </div>
      </div>

      {/* 6 Course-Specific KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.to}
              className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] hover:border-[var(--nx-border-light)] p-4 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--nx-text-secondary)]">
                  {card.label}
                </span>
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${card.color}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-[var(--nx-text-primary)] mt-2.5">
                {card.value}
              </p>
              <p className="text-[11px] text-[var(--nx-text-secondary)] mt-1 truncate">
                {card.sub}
              </p>
            </Link>
          );
        })}
      </div>

      {/* Charts Row 1: Submissions & Attendance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[var(--nx-text-primary)]">
              Assignment Submission Statistics
            </h2>
            <Link
              href="/teacher/assignments"
              className="text-xs font-medium text-[var(--nx-accent-text)] hover:underline"
            >
              Manage Assignments
            </Link>
          </div>
          {submissionStats.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-[var(--nx-text-secondary)]">
              No assignments created for {course.course_code} yet
            </div>
          ) : (
            <div className="h-64 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={submissionStats}
                  margin={{ top: 5, right: 8, left: -10, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--nx-chart-grid)" />
                  <XAxis
                    dataKey="title"
                    tick={{ fontSize: 11, fill: '#AAB8C6' }}
                    tickFormatter={(v: string) =>
                      v.length > 10 ? `${v.slice(0, 10)}…` : v
                    }
                  />
                  <YAxis
                    allowDecimals={false}
                    width={32}
                    tick={{ fontSize: 11, fill: '#AAB8C6' }}
                  />
                  <Tooltip contentStyle={NEXORA_TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '12px', color: '#AAB8C6' }} />
                  <Bar
                    dataKey="evaluated"
                    name="Evaluated"
                    fill="#10B981"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="pending"
                    name="Pending"
                    fill="#F59E0B"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[var(--nx-text-primary)]">
              Course Attendance Statistics
            </h2>
            <Link
              href="/teacher/attendance"
              className="text-xs font-medium text-[var(--nx-accent-text)] hover:underline"
            >
              Mark Attendance
            </Link>
          </div>
          {attendanceChart.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-sm text-[var(--nx-text-secondary)]">
              <CalendarCheck className="w-8 h-8 text-[var(--nx-text-secondary)] opacity-50 mb-2" />
              No attendance records recorded for {course.course_code} yet
            </div>
          ) : (
            <div className="h-64 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={attendanceChart}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="45%"
                    innerRadius={42}
                    outerRadius={70}
                    paddingAngle={3}
                  >
                    {attendanceChart.map((_, index) => (
                      <Cell
                        key={index}
                        fill={PIE_COLORS[index % PIE_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={NEXORA_TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '12px', color: '#AAB8C6' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Charts Row 2: Course Performance + Recent Enrollments */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5">
          <h2 className="text-base font-semibold text-[var(--nx-text-primary)] mb-4">
            Course Performance Analytics (Avg %)
          </h2>
          {coursePerformance.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-[var(--nx-text-secondary)]">
              No graded assignments or completed quizzes in {course.course_code}{' '}
              yet
            </div>
          ) : (
            <div className="h-64 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={coursePerformance}
                  margin={{ top: 5, right: 8, left: -10, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--nx-chart-grid)" />
                  <XAxis
                    dataKey="title"
                    tick={{ fontSize: 11, fill: '#AAB8C6' }}
                    tickFormatter={(v: string) =>
                      v.length > 10 ? `${v.slice(0, 10)}…` : v
                    }
                  />
                  <YAxis
                    domain={[0, 100]}
                    width={36}
                    tick={{ fontSize: 11, fill: '#AAB8C6' }}
                  />
                  <Tooltip contentStyle={NEXORA_TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '12px', color: '#AAB8C6' }} />
                  <Bar
                    dataKey="avg_assignment_score"
                    name="Avg Assignment %"
                    fill="var(--nx-chart-secondary)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="avg_quiz_score"
                    name="Avg Quiz %"
                    fill="var(--nx-chart-primary)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[var(--nx-text-primary)] flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--nx-accent-text)]" />
              Student Enrollment ({stats?.total_students ?? 0})
            </h2>
            <Link
              href={`/teacher/courses/${course.id}`}
              className="text-xs font-medium text-[var(--nx-accent-text)] hover:underline flex items-center gap-1"
            >
              Roster <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {enrollmentStats.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-[var(--nx-text-secondary)] py-8">
              No students enrolled in {course.course_code} yet
            </div>
          ) : (
            <div className="space-y-2.5 overflow-y-auto max-h-64 pr-1">
              {enrollmentStats.map((st) => (
                <div
                  key={st.id}
                  className="p-2.5 rounded-xl bg-[var(--nx-elevated)] border border-[var(--nx-border)] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--nx-text-primary)] truncate">
                      {st.full_name}
                    </p>
                    <p className="text-[11px] text-[var(--nx-text-secondary)] truncate">
                      {st.email}
                    </p>
                  </div>
                  <span className="text-[11px] text-[var(--nx-text-secondary)] shrink-0">
                    {st.enrolled_at
                      ? new Date(st.enrolled_at).toLocaleDateString()
                      : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Recent Activities & Upcoming Academic Events */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[var(--nx-text-primary)] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--nx-accent-text)]" />
              Recent Activities
            </h2>
            <Link
              href="/teacher/submissions"
              className="text-xs font-medium text-[var(--nx-accent-text)] hover:underline flex items-center gap-1"
            >
              Submissions <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {recentActivities.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-[var(--nx-text-secondary)] py-8">
              No recent activity in {course.course_code}
            </div>
          ) : (
            <div className="space-y-3 overflow-y-auto max-h-64 pr-1">
              {recentActivities.map((act, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3 p-2.5 rounded-xl bg-[var(--nx-elevated)] border border-[var(--nx-border)]"
                >
                  <span
                    className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                      act.type === 'submission'
                        ? 'bg-[#F59E0B]'
                        : act.type === 'quiz'
                          ? 'bg-[var(--nx-accent-text)]'
                          : 'bg-[#506375]'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-sm text-[var(--nx-text-primary)] leading-snug">
                      {act.description}
                    </p>
                    <p className="text-[11px] text-[var(--nx-text-secondary)] mt-0.5">
                      {act.time ? new Date(act.time).toLocaleString() : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[var(--nx-text-primary)] flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[var(--nx-accent-text)]" />
              Upcoming Academic Events
            </h2>
            <Link
              href="/teacher/quizzes"
              className="text-xs font-medium text-[var(--nx-accent-text)] hover:underline flex items-center gap-1"
            >
              Quizzes <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {upcomingEvents.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-[var(--nx-text-secondary)] py-8">
              No upcoming deadlines or quizzes scheduled
            </div>
          ) : (
            <div className="space-y-3 overflow-y-auto max-h-64 pr-1">
              {upcomingEvents.map((evt) => (
                <div
                  key={`${evt.kind}-${evt.id}`}
                  className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[var(--nx-elevated)] border border-[var(--nx-border)]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                          evt.kind === 'quiz'
                            ? 'bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)]'
                            : 'bg-emerald-500/15 text-[#10B981]'
                        }`}
                      >
                        {evt.kind}
                      </span>
                      <p className="text-sm font-medium text-[var(--nx-text-primary)] truncate">
                        {evt.title}
                      </p>
                    </div>
                    <p className="text-xs text-[var(--nx-text-secondary)] mt-1">{evt.meta}</p>
                  </div>
                  <span className="text-[11px] text-[var(--nx-text-secondary)] shrink-0">
                    {evt.event_time
                      ? new Date(evt.event_time).toLocaleDateString()
                      : 'Open'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
