'use client';

import React from 'react';
import Link from 'next/link';
import { CalendarCheck } from 'lucide-react';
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

const PIE_COLORS = ['#10B981', '#F59E0B', '#F43F5E'];

const NEXORA_TOOLTIP_STYLE = {
  backgroundColor: 'var(--nx-card)',
  borderColor: 'var(--nx-border)',
  borderRadius: '0.75rem',
  color: 'var(--nx-text-primary)',
};

export interface TeacherDashboardChartsProps {
  courseCode: string;
  submissionStats: Array<{ title: string; pending: number; evaluated: number }>;
  attendanceChart: Array<{ name: string; value: number }>;
  coursePerformance: Array<{
    title: string;
    kind: string;
    avg_quiz_score: number;
    avg_assignment_score: number;
  }>;
  enrollmentCard: React.ReactNode;
}

export default function TeacherDashboardCharts({
  courseCode,
  submissionStats,
  attendanceChart,
  coursePerformance,
  enrollmentCard,
}: TeacherDashboardChartsProps) {
  return (
    <>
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
              No assignments created for {courseCode} yet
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
              No attendance records recorded for {courseCode} yet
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
              No graded assignments or completed quizzes in {courseCode} yet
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

        {enrollmentCard}
      </div>
    </>
  );
}
