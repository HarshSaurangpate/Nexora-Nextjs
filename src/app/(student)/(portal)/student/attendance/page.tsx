'use client';

import { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { CalendarCheck } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import { AttendanceRecord, StudentAttendanceStat } from '@/types';
import Loader from '@/components/common/Loader';
import EmptyState from '@/components/common/EmptyState';

export default function StudentAttendancePage() {
  const [stats, setStats] = useState<StudentAttendanceStat[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [courseFilter, setCourseFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiClient.get<StudentAttendanceStat[]>(
          '/attendance/stats'
        );
        if (res.success) setStats(res.data || []);
      } catch (err) {
        toast.error(extractErrorMessage(err, 'Failed to load attendance stats'));
      }
    })();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const url = courseFilter
          ? `/attendance?course_id=${courseFilter}`
          : '/attendance';
        const res = await apiClient.get<AttendanceRecord[]>(url);
        if (res.success) setRecords(res.data || []);
      } catch (err) {
        toast.error(
          extractErrorMessage(err, 'Failed to load attendance history')
        );
      } finally {
        setLoading(false);
      }
    })();
  }, [courseFilter]);

  if (loading) return <Loader text="Loading attendance..." />;

  const statusBadge = (s: string) => {
    if (s === 'present') return 'bg-emerald-500/15 text-[#10B981] border border-emerald-500/30';
    if (s === 'late') return 'bg-amber-500/15 text-[#F59E0B] border border-amber-500/30';
    return 'bg-rose-500/15 text-[#F43F5E] border border-rose-500/30';
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">My Attendance</h1>
        <p className="text-sm text-[var(--nx-text-secondary)] mt-0.5">
          View your attendance percentages and daily class history
        </p>
      </div>

      {stats.length > 0 && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {stats.map((st) => (
              <div
                key={st.course_id}
                className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--nx-accent-text)]">
                    {st.course_code}
                  </span>
                  <span className="text-lg font-bold text-[var(--nx-text-primary)]">
                    {st.percentage}%
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-[var(--nx-text-primary)] mt-1">
                  {st.course_title}
                </h3>
                <div className="w-full h-2 bg-[var(--nx-elevated)] rounded-full overflow-hidden mt-3">
                  <div
                    className={`h-full rounded-full ${
                      st.percentage >= 75 ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                    }`}
                    style={{ width: `${st.percentage}%` }}
                  />
                </div>
                <div className="flex justify-between text-xs text-[var(--nx-text-secondary)] mt-3">
                  <span>Present: {st.present}</span>
                  <span>Late: {st.late}</span>
                  <span>Absent: {st.absent}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5">
            <h2 className="text-base font-semibold text-[var(--nx-text-primary)] mb-4">
              Attendance by Course (%)
            </h2>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stats}
                  margin={{ top: 5, right: 10, left: -15, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--nx-chart-grid)" />
                  <XAxis
                    dataKey="course_code"
                    tick={{ fontSize: 12, fill: '#AAB8C6' }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 12, fill: '#AAB8C6' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--nx-card)',
                      borderColor: 'var(--nx-border)',
                      borderRadius: '0.75rem',
                      color: 'var(--nx-text-primary)',
                    }}
                  />
                  <Bar
                    dataKey="percentage"
                    name="Attendance %"
                    fill="var(--nx-chart-primary)"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h2 className="text-lg font-semibold text-[var(--nx-text-primary)]">
          Attendance History
        </h2>
        <select
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          className="w-full sm:w-auto px-3.5 py-2.5 nx-input text-sm"
        >
          <option value="">All Courses</option>
          {stats.map((s) => (
            <option key={s.course_id} value={s.course_id}>
              {s.course_code} — {s.course_title}
            </option>
          ))}
        </select>
      </div>

      {records.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="No attendance records yet"
          description="Your daily attendance records will appear here once marked by your instructor."
        />
      ) : (
        <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] overflow-hidden">
          <div className="md:hidden divide-y divide-[var(--nx-border)]">
            {records.map((rec) => (
              <div
                key={rec.id}
                className="p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--nx-text-primary)]">
                    {new Date(rec.date).toLocaleDateString()}
                  </p>
                  <p className="text-xs text-[var(--nx-text-secondary)] mt-0.5 break-words">
                    {rec.course_code} — {rec.course_title}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize shrink-0 ${statusBadge(
                    rec.status
                  )}`}
                >
                  {rec.status}
                </span>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] text-xs font-semibold text-[var(--nx-text-secondary)] uppercase">
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4">Course</th>
                  <th className="py-3.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--nx-border)] text-sm">
                {records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[var(--nx-elevated)]/40">
                    <td className="py-3 px-4 font-medium text-[var(--nx-text-primary)]">
                      {new Date(rec.date).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4 text-[var(--nx-text-secondary)]">
                      {rec.course_code} — {rec.course_title}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${statusBadge(
                          rec.status
                        )}`}
                      >
                        {rec.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
