'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { toast } from 'react-toastify';
import {
  BookOpen,
  Users,
  FileText,
  Clock,
  ClipboardList,
  Activity,
  ArrowRight,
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
} from 'recharts';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import Loader from '@/components/common/Loader';

interface TeacherDashboardData {
  stats: {
    total_courses: number;
    total_students: number;
    total_assignments: number;
    pending_submissions: number;
    upcoming_quizzes: number;
  };
  enrollment_stats: Array<{ title: string; course_code: string; students: number }>;
  submission_stats: Array<{ title: string; pending: number; evaluated: number }>;
  course_performance: Array<{
    title: string;
    avg_quiz_score: number;
    avg_assignment_score: number;
  }>;
  recent_activities: Array<{ type: string; description: string; time: string }>;
}

export default function TeacherDashboardPage() {
  const [data, setData] = useState<TeacherDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        const res = await apiClient.get<TeacherDashboardData>('/dashboard/teacher');
        if (res.success && res.data) setData(res.data);
      } catch (err) {
        toast.error(extractErrorMessage(err, 'Failed to load dashboard'));
      } finally {
        setLoading(false);
      }
    };
    fetchDashboard();
  }, []);

  if (loading) return <Loader text="Loading teacher dashboard..." />;

  const stats = data?.stats;
  const enrollmentStats = data?.enrollment_stats || [];
  const submissionStats = data?.submission_stats || [];
  const coursePerformance = data?.course_performance || [];
  const recentActivities = data?.recent_activities || [];

  const statCards = [
    {
      label: 'Total Courses',
      value: stats?.total_courses ?? 0,
      icon: BookOpen,
      color: 'bg-indigo-50 text-indigo-600',
      to: '/teacher/courses',
    },
    {
      label: 'Total Students',
      value: stats?.total_students ?? 0,
      icon: Users,
      color: 'bg-blue-50 text-blue-600',
      to: '/teacher/courses',
    },
    {
      label: 'Total Assignments',
      value: stats?.total_assignments ?? 0,
      icon: FileText,
      color: 'bg-emerald-50 text-emerald-600',
      to: '/teacher/assignments',
    },
    {
      label: 'Pending Submissions',
      value: stats?.pending_submissions ?? 0,
      icon: Clock,
      color: 'bg-amber-50 text-amber-600',
      to: '/teacher/submissions',
    },
    {
      label: 'Upcoming Quizzes',
      value: stats?.upcoming_quizzes ?? 0,
      icon: ClipboardList,
      color: 'bg-violet-50 text-violet-600',
      to: '/teacher/quizzes',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Teacher Dashboard
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Overview of your courses, students, and academic activity
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/teacher/courses"
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-xl transition-colors"
          >
            Manage Courses
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {statCards.map((card) => {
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

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            Student Enrollment by Course
          </h2>
          {enrollmentStats.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-400">
              No course enrollment data yet
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={enrollmentStats}
                  margin={{ top: 5, right: 10, left: -15, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="course_code"
                    tick={{ fontSize: 12, fill: '#64748b' }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: '#64748b' }}
                  />
                  <Tooltip />
                  <Bar
                    dataKey="students"
                    name="Enrolled Students"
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
            Assignment Submission Statistics
          </h2>
          {submissionStats.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-400">
              No assignment submissions yet
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={submissionStats}
                  margin={{ top: 5, right: 10, left: -15, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="title"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={(v: string) =>
                      v.length > 14 ? `${v.slice(0, 14)}…` : v
                    }
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: '#64748b' }}
                  />
                  <Tooltip />
                  <Legend />
                  <Bar
                    dataKey="evaluated"
                    name="Evaluated"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="pending"
                    name="Pending"
                    fill="#f59e0b"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Charts Row 2 + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            Course Performance Analytics (Avg %)
          </h2>
          {coursePerformance.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-400">
              No performance data available yet
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={coursePerformance}
                  margin={{ top: 5, right: 10, left: -15, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="title"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={(v: string) =>
                      v.length > 14 ? `${v.slice(0, 14)}…` : v
                    }
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 12, fill: '#64748b' }}
                  />
                  <Tooltip />
                  <Legend />
                  <Bar
                    dataKey="avg_assignment_score"
                    name="Avg Assignment %"
                    fill="#3b82f6"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="avg_quiz_score"
                    name="Avg Quiz %"
                    fill="#6366f1"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Activity className="w-4 h-4 text-indigo-600" />
              Recent Activities
            </h2>
            <Link
              href="/teacher/submissions"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
            >
              View all <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {recentActivities.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-400 py-8">
              No recent activity
            </div>
          ) : (
            <div className="space-y-3 overflow-y-auto max-h-64 pr-1">
              {recentActivities.map((act, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3 p-2.5 rounded-xl bg-slate-50"
                >
                  <span
                    className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                      act.type === 'submission'
                        ? 'bg-amber-500'
                        : 'bg-indigo-600'
                    }`}
                  />
                  <div className="min-w-0">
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
