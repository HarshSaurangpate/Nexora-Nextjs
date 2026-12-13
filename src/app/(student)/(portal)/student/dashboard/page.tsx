'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'react-toastify';
import {
  BookOpen,
  Clock,
  CheckCircle2,
  ClipboardList,
  CalendarCheck,
  Activity,
  Bot,
  ArrowLeftRight,
  ArrowUpRight,
  Layers,
  HelpCircle,
  Upload,
  PlayCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { useAuth } from '@/contexts/AuthContext';
import { apiClient, extractErrorMessage, getFileUrl } from '@/lib/api/client';
import { QuestionBankStats } from '@/types';
import Loader from '@/components/common/Loader';

const PIE_COLORS = ['#10b981', '#f59e0b', '#ef4444'];

interface StudentDashboardData {
  stats: {
    enrolled_courses: number;
    pending_assignments: number;
    completed_assignments: number;
    upcoming_quizzes: number;
    attendance_percentage: number;
  };
  attendance_breakdown: Array<{ name: string; value: number }>;
  quiz_performance: Array<{
    title: string;
    obtained: number;
    max_marks: number;
    percentage: number;
  }>;
  course_progress: Array<{
    id: number;
    title: string;
    total_assignments: number;
    completed_assignments: number;
    progress_percentage: number;
  }>;
  recent_activities: Array<{ type: string; description: string; time: string }>;
}

export default function StudentDashboardPage() {
  const { selectedCourse } = useAuth();
  const router = useRouter();
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [qbStats, setQbStats] = useState<QuestionBankStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!selectedCourse) {
      router.replace('/student/select-course');
      return;
    }
    const fetchDashboard = async () => {
      try {
        const [res, qbRes] = await Promise.all([
          apiClient.get<StudentDashboardData>('/dashboard/student'),
          apiClient
            .get<{ stats: QuestionBankStats }>(
              `/question-bank/${selectedCourse.id}?limit=1`
            )
            .catch(() => null),
        ]);
        if (res.success && res.data) setData(res.data);
        if (qbRes?.success && qbRes.data?.stats) {
          setQbStats(qbRes.data.stats);
        }
      } catch (err) {
        toast.error(extractErrorMessage(err, 'Failed to load dashboard'));
      } finally {
        setLoading(false);
      }
    };
    fetchDashboard();
  }, [selectedCourse, router]);

  if (!selectedCourse) {
    return <Loader text="Redirecting to course selection..." />;
  }

  if (loading) return <Loader text="Loading student dashboard..." />;

  const stats = data?.stats;
  const attendanceBreakdown = (data?.attendance_breakdown || []).filter(
    (d) => d.value > 0
  );
  const quizPerformance = data?.quiz_performance || [];
  const courseProgress = data?.course_progress || [];
  const recentActivities = data?.recent_activities || [];

  const assignmentCompletionData = [
    { name: 'Completed', value: stats?.completed_assignments ?? 0 },
    { name: 'Pending', value: stats?.pending_assignments ?? 0 },
  ].filter((d) => d.value > 0);

  const cards = [
    {
      label: 'Enrolled Courses',
      value: stats?.enrolled_courses ?? 0,
      icon: BookOpen,
      color: 'bg-indigo-50 text-indigo-600',
      to: '/student/courses',
    },
    {
      label: 'Pending Assignments',
      value: stats?.pending_assignments ?? 0,
      icon: Clock,
      color: 'bg-amber-50 text-amber-600',
      to: '/student/assignments',
    },
    {
      label: 'Completed Assignments',
      value: stats?.completed_assignments ?? 0,
      icon: CheckCircle2,
      color: 'bg-emerald-50 text-emerald-600',
      to: '/student/submissions',
    },
    {
      label: 'Upcoming Quizzes',
      value: stats?.upcoming_quizzes ?? 0,
      icon: ClipboardList,
      color: 'bg-blue-50 text-blue-600',
      to: '/student/quizzes',
    },
    {
      label: 'Attendance',
      value: `${stats?.attendance_percentage ?? 100}%`,
      icon: CalendarCheck,
      color: 'bg-violet-50 text-violet-600',
      to: '/student/attendance',
    },
    {
      label: 'Question Bank',
      value: qbStats?.total_questions ?? 0,
      icon: HelpCircle,
      color: 'bg-teal-50 text-teal-600',
      to: `/student/question-bank?courseId=${selectedCourse.id}`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Student Dashboard
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track your course progress, assignments, quizzes, and attendance
          </p>
        </div>
        <Link
          href="/student/ai-chat"
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl inline-flex items-center gap-2 self-start sm:self-auto"
        >
          <Bot className="w-4 h-4" />
          Ask EduSphere AI
        </Link>
      </div>

      {/* Selected Course Hero Banner */}
      <div className="bg-white rounded-2xl border border-indigo-200/80 p-5 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 shadow-2xs">
        <div className="flex items-center gap-4">
          <div className="w-24 h-16 rounded-xl bg-slate-50 border border-slate-200/70 p-1.5 flex items-center justify-center shrink-0">
            {selectedCourse.thumbnail_url ? (
              <img
                src={getFileUrl(selectedCourse.thumbnail_url) || ''}
                alt={selectedCourse.course_code}
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <BookOpen className="w-7 h-7 text-indigo-500" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold">
                {selectedCourse.course_code}
              </span>
              {selectedCourse.category && (
                <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-medium">
                  {selectedCourse.category}
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 mt-1">
              {selectedCourse.title}
            </h2>
            {selectedCourse.teacher_name && (
              <p className="text-xs text-slate-500 mt-0.5">
                Instructor:{' '}
                <span className="font-medium text-slate-700">
                  {selectedCourse.teacher_name}
                </span>
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-center">
          <Link
            href="/student/modules"
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Layers className="w-3.5 h-3.5" />
            Modules & Syllabus
          </Link>
          <Link
            href="/student/question-bank"
            className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Question Bank
          </Link>
          <Link
            href={`/student/courses/${selectedCourse.id}`}
            className="px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            Course Materials <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
          <Link
            href="/student/select-course"
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            Switch Course
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.to}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 hover:shadow-sm transition-shadow"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  {card.label}
                </span>
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center ${card.color}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-3">
                {card.value}
              </p>
            </Link>
          );
        })}
      </div>

      {/* Collaborative Question Bank Section */}
      <div className="bg-white rounded-2xl border border-emerald-200/80 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <HelpCircle className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Collaborative Question Bank
              </h2>
              <span className="px-2.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold">
                {selectedCourse.course_code}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Upload 4-question <code>.txt</code> sets, study peer MCQs, and
              launch Practice, Quick, or Random quizzes.
            </p>
            <div className="flex flex-wrap items-center gap-4 mt-2.5 text-xs text-slate-600">
              <span>
                <strong>{qbStats?.total_questions ?? 0}</strong> Questions
              </span>
              <span>
                <strong>{qbStats?.total_contributors ?? 0}</strong> Contributors
              </span>
              <span>
                <strong>{qbStats?.total_quizzes_available ?? 0}</strong> Quizzes
              </span>
              <span>
                <strong>{qbStats?.my_questions ?? 0}</strong> Added by Me
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href={`/student/question-bank?courseId=${selectedCourse.id}`}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <HelpCircle className="w-4 h-4 text-indigo-600" />
            Open Question Bank
          </Link>
          <Link
            href={`/student/question-bank?courseId=${selectedCourse.id}&action=upload`}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <Upload className="w-4 h-4" />
            Insert Questions
          </Link>
          {(qbStats?.total_questions ?? 0) > 0 && (
            <Link
              href={`/student/question-bank?courseId=${selectedCourse.id}&action=quiz`}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <PlayCircle className="w-4 h-4" />
              Take Quiz
            </Link>
          )}
        </div>
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            Course Progress (%)
          </h2>
          {courseProgress.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-slate-400">
              Enroll in courses to track progress
            </div>
          ) : (
            <div className="h-60 sm:h-64 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={courseProgress}
                  margin={{ top: 5, right: 8, left: -10, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="title"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={(v: string) =>
                      v.length > 10 ? `${v.slice(0, 10)}…` : v
                    }
                  />
                  <YAxis
                    domain={[0, 100]}
                    width={36}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <Tooltip />
                  <Bar
                    dataKey="progress_percentage"
                    name="Completion %"
                    fill="#4f46e5"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            Quiz Performance (%)
          </h2>
          {quizPerformance.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-slate-400">
              Complete a quiz to see your scores
            </div>
          ) : (
            <div className="h-60 sm:h-64 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={quizPerformance}
                  margin={{ top: 5, right: 8, left: -10, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="title"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={(v: string) =>
                      v.length > 10 ? `${v.slice(0, 10)}…` : v
                    }
                  />
                  <YAxis
                    domain={[0, 100]}
                    width={36}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <Tooltip />
                  <Bar
                    dataKey="percentage"
                    name="Score %"
                    fill="#3b82f6"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Charts Row 2 + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            Assignment Completion
          </h2>
          {assignmentCompletionData.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-sm text-slate-400">
              No assignment data yet
            </div>
          ) : (
            <div className="h-60 sm:h-64 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={assignmentCompletionData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="45%"
                    innerRadius={42}
                    outerRadius={68}
                    paddingAngle={4}
                  >
                    <Cell fill="#10b981" />
                    <Cell fill="#f59e0b" />
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            Attendance Statistics
          </h2>
          {attendanceBreakdown.length === 0 ? (
            <div className="h-60 sm:h-64 flex items-center justify-center text-sm text-slate-400">
              No attendance records yet
            </div>
          ) : (
            <div className="h-60 sm:h-64 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={attendanceBreakdown}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="45%"
                    innerRadius={42}
                    outerRadius={68}
                    paddingAngle={4}
                  >
                    {attendanceBreakdown.map((_, idx) => (
                      <Cell
                        key={idx}
                        fill={PIE_COLORS[idx % PIE_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2 mb-4">
            <Activity className="w-4 h-4 text-indigo-600" />
            Recent Activities
          </h2>
          {recentActivities.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-sm text-slate-400">
              No recent activity
            </div>
          ) : (
            <div className="space-y-3 max-h-52 overflow-y-auto pr-1">
              {recentActivities.map((act, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl bg-slate-50 flex items-start gap-2.5"
                >
                  <span
                    className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                      act.type === 'quiz' ? 'bg-blue-600' : 'bg-emerald-500'
                    }`}
                  />
                  <div>
                    <p className="text-sm text-slate-700 leading-snug">
                      {act.description}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {act.time ? new Date(act.time).toLocaleString() : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
