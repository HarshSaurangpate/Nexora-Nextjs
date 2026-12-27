'use client';

import Link from 'next/link';
import { Activity } from 'lucide-react';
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

const PIE_COLORS = ['#10B981', '#F59E0B', '#F43F5E'];

const NEXORA_TOOLTIP_STYLE = {
  backgroundColor: 'var(--nx-card)',
  borderColor: 'var(--nx-border)',
  borderRadius: '0.75rem',
  color: 'var(--nx-text-primary)',
};

export interface StudentDashboardChartsProps {
  courseProgress: Array<{
    id: number;
    title: string;
    total_assignments: number;
    completed_assignments: number;
    progress_percentage: number;
  }>;
  quizPerformance: Array<{
    title: string;
    obtained: number;
    max_marks: number;
    percentage: number;
  }>;
  assignmentCompletionData: Array<{ name: string; value: number }>;
  attendanceBreakdown: Array<{ name: string; value: number }>;
  recentActivities: Array<{ type: string; description: string; time: string }>;
}

export default function StudentDashboardCharts({
  courseProgress,
  quizPerformance,
  assignmentCompletionData,
  attendanceBreakdown,
  recentActivities,
}: StudentDashboardChartsProps) {
  return (
    <>
      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5">
          <h2 className="text-base font-semibold text-[var(--nx-text-primary)] mb-4">
            Course Progress (%)
          </h2>
          {courseProgress.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-[var(--nx-text-secondary)]">
              Enroll in courses to track progress
            </div>
          ) : (
            <div className="h-60 sm:h-64 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={courseProgress}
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
                  <Bar
                    dataKey="progress_percentage"
                    name="Completion %"
                    fill="var(--nx-chart-primary)"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5">
          <h2 className="text-base font-semibold text-[var(--nx-text-primary)] mb-4">
            Quiz Performance (%)
          </h2>
          {quizPerformance.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-[var(--nx-text-secondary)]">
              Complete a quiz to see your scores
            </div>
          ) : (
            <div className="h-60 sm:h-64 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={quizPerformance}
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
                  <Bar
                    dataKey="percentage"
                    name="Score %"
                    fill="var(--nx-chart-secondary)"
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
        <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5">
          <h2 className="text-base font-semibold text-[var(--nx-text-primary)] mb-4">
            Assignment Completion
          </h2>
          {assignmentCompletionData.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-sm text-[var(--nx-text-secondary)]">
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
                    <Cell fill="#10B981" />
                    <Cell fill="#F59E0B" />
                  </Pie>
                  <Tooltip contentStyle={NEXORA_TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '12px', color: '#AAB8C6' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5">
          <h2 className="text-base font-semibold text-[var(--nx-text-primary)] mb-4">
            Attendance Statistics
          </h2>
          {attendanceBreakdown.length === 0 ? (
            <div className="h-60 sm:h-64 flex items-center justify-center text-sm text-[var(--nx-text-secondary)]">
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
                  <Tooltip contentStyle={NEXORA_TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '12px', color: '#AAB8C6' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[var(--nx-text-primary)] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--nx-accent-text)]" />
              Recent Activities
            </h2>
            <Link
              href="/student/submissions"
              className="text-xs font-medium text-[var(--nx-accent-text)] hover:underline"
            >
              View All
            </Link>
          </div>
          {recentActivities.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-sm text-[var(--nx-text-secondary)]">
              No recent activity
            </div>
          ) : (
            <div className="space-y-3 max-h-52 overflow-y-auto pr-1">
              {recentActivities.map((act, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl bg-[var(--nx-elevated)] border border-[var(--nx-border)] flex items-start gap-2.5"
                >
                  <span
                    className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                      act.type === 'quiz' ? 'bg-[var(--nx-accent-text)]' : 'bg-[#10B981]'
                    }`}
                  />
                  <div>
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
      </div>
    </>
  );
}
