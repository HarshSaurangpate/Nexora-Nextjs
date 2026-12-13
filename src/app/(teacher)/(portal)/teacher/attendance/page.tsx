'use client';

import { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { CalendarCheck, Save, BarChart3, Users } from 'lucide-react';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import { useAuth } from '@/contexts/AuthContext';
import {
  AttendanceRecord,
  AttendanceStatus,
  Course,
  CourseAttendanceReportRow,
  EnrolledStudent,
} from '@/types';
import Loader from '@/components/common/Loader';
import EmptyState from '@/components/common/EmptyState';

export default function TeacherAttendancePage() {
  const { selectedCourse: activeCourse } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourse, setSelectedCourse] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [tab, setTab] = useState<'mark' | 'report'>('mark');

  const [students, setStudents] = useState<EnrolledStudent[]>([]);
  const [statusMap, setStatusMap] = useState<Record<number, AttendanceStatus>>(
    {}
  );
  const [report, setReport] = useState<CourseAttendanceReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const fetchCourses = async () => {
      try {
        const res = await apiClient.get<Course[]>('/courses');
        if (res.success && res.data && res.data.length > 0) {
          setCourses(res.data);
          const preferred =
            activeCourse?.id && res.data.some((c) => c.id === activeCourse.id)
              ? String(activeCourse.id)
              : String(res.data[0].id);
          setSelectedCourse(preferred);
        }
      } catch (err) {
        toast.error(extractErrorMessage(err, 'Failed to load courses'));
      } finally {
        setLoading(false);
      }
    };
    fetchCourses();
  }, [activeCourse?.id]);

  useEffect(() => {
    if (!selectedCourse) return;
    let active = true;
    (async () => {
      setLoadingRoster(true);
      try {
        if (tab === 'mark') {
          const [studRes, attRes] = await Promise.all([
            apiClient.get<EnrolledStudent[]>(
              `/courses/${selectedCourse}/students`
            ),
            apiClient.get<AttendanceRecord[]>(
              `/attendance?course_id=${selectedCourse}&date=${date}`
            ),
          ]);
          if (!active) return;
          const studentList = studRes.data || [];
          setStudents(studentList);

          const map: Record<number, AttendanceStatus> = {};
          studentList.forEach((s) => {
            map[s.id] = 'present';
          });
          (attRes.data || []).forEach((rec) => {
            map[rec.student_id] = rec.status;
          });
          setStatusMap(map);
        } else {
          const res = await apiClient.get<CourseAttendanceReportRow[]>(
            `/attendance/report/${selectedCourse}`
          );
          if (active && res.success) setReport(res.data || []);
        }
      } catch (err) {
        if (active) {
          toast.error(extractErrorMessage(err, 'Failed to load attendance data'));
        }
      } finally {
        if (active) setLoadingRoster(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [tab, selectedCourse, date]);

  const handleSave = async () => {
    if (!selectedCourse || students.length === 0) return;
    setSaving(true);
    try {
      const records = students.map((s) => ({
        student_id: s.id,
        status: statusMap[s.id] || 'present',
      }));
      await apiClient.post('/attendance', {
        course_id: parseInt(selectedCourse, 10),
        date,
        records,
      });
      toast.success('Attendance saved successfully');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save attendance'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loader text="Loading courses..." />;

  if (courses.length === 0) {
    return (
      <EmptyState
        icon={CalendarCheck}
        title="No courses available"
        description="Create a course and enroll students before marking attendance."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">
            Attendance Management
          </h1>
          <p className="text-sm text-[var(--nx-text-secondary)] mt-0.5">
            Mark daily attendance and inspect student attendance reports
          </p>
        </div>

        <div className="inline-flex bg-[var(--nx-card)] p-1 rounded-xl border border-[var(--nx-border)] self-start">
          <button
            type="button"
            onClick={() => setTab('mark')}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
              tab === 'mark'
                ? 'bg-[#8B5CF6] text-white'
                : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]'
            }`}
          >
            <CalendarCheck className="w-4 h-4" />
            Mark Attendance
          </button>
          <button
            type="button"
            onClick={() => setTab('report')}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
              tab === 'report'
                ? 'bg-[#8B5CF6] text-white'
                : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            Course Report
          </button>
        </div>
      </div>

      <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-4 flex flex-wrap items-center gap-4">
        <div>
          <label className="block text-xs font-medium text-[var(--nx-text-secondary)] mb-1">
            Select Course
          </label>
          <select
            value={selectedCourse}
            onChange={(e) => setSelectedCourse(e.target.value)}
            className="nx-input px-3.5 py-2 rounded-xl text-sm"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.course_code} — {c.title}
              </option>
            ))}
          </select>
        </div>

        {tab === 'mark' && (
          <div>
            <label className="block text-xs font-medium text-[var(--nx-text-secondary)] mb-1">
              Date
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="nx-input px-3.5 py-2 rounded-xl text-sm"
            />
          </div>
        )}
      </div>

      {loadingRoster ? (
        <Loader text="Loading student roster..." />
      ) : tab === 'mark' ? (
        students.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No students enrolled"
            description="Enroll students in this course to mark their attendance."
          />
        ) : (
          <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] overflow-hidden">
            <div className="md:hidden divide-y divide-[var(--nx-border)]">
              {students.map((st) => {
                const current = statusMap[st.id] || 'present';
                return (
                  <div key={st.id} className="p-4 space-y-2.5">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-[var(--nx-text-primary)] truncate">
                        {st.full_name}
                      </p>
                      <p className="text-xs text-[var(--nx-text-secondary)] truncate">
                        {st.email}
                      </p>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {(['present', 'absent', 'late'] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() =>
                            setStatusMap({ ...statusMap, [st.id]: s })
                          }
                          className={`min-h-10 px-2 rounded-xl text-xs font-semibold capitalize border transition-colors ${
                            current === s
                              ? s === 'present'
                                ? 'bg-[#10B981] text-white border-[#10B981]'
                                : s === 'absent'
                                  ? 'bg-[#F43F5E] text-white border-[#F43F5E]'
                                  : 'bg-[#F59E0B] text-white border-[#F59E0B]'
                              : 'bg-[var(--nx-elevated)] text-[var(--nx-text-secondary)] border-[var(--nx-border)] hover:text-[var(--nx-text-primary)]'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--nx-border)] bg-[var(--nx-elevated)] text-xs font-semibold text-[var(--nx-text-secondary)] uppercase">
                    <th className="py-3.5 px-4">Student</th>
                    <th className="py-3.5 px-4">Email</th>
                    <th className="py-3.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--nx-border)] text-sm">
                  {students.map((st) => {
                    const current = statusMap[st.id] || 'present';
                    return (
                      <tr key={st.id} className="hover:bg-[var(--nx-elevated)]/60">
                        <td className="py-3.5 px-4 font-medium text-[var(--nx-text-primary)]">
                          {st.full_name}
                        </td>
                        <td className="py-3.5 px-4 text-[var(--nx-text-secondary)]">
                          {st.email}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap gap-2">
                            {(['present', 'absent', 'late'] as const).map(
                              (s) => (
                                <button
                                  key={s}
                                  type="button"
                                  onClick={() =>
                                    setStatusMap({ ...statusMap, [st.id]: s })
                                  }
                                  className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize border transition-colors ${
                                    current === s
                                      ? s === 'present'
                                        ? 'bg-[#10B981] text-white border-[#10B981]'
                                        : s === 'absent'
                                          ? 'bg-[#F43F5E] text-white border-[#F43F5E]'
                                          : 'bg-[#F59E0B] text-white border-[#F59E0B]'
                                      : 'bg-[var(--nx-elevated)] text-[var(--nx-text-secondary)] border-[var(--nx-border)] hover:text-[var(--nx-text-primary)]'
                                  }`}
                                >
                                  {s}
                                </button>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="p-4 border-t border-[var(--nx-border)] flex justify-end bg-[var(--nx-elevated)]">
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="px-5 py-2.5 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl inline-flex items-center gap-2 disabled:opacity-60 transition-colors"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Attendance'}
              </button>
            </div>
          </div>
        )
      ) : report.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No attendance data"
          description="Mark attendance to generate course statistics."
        />
      ) : (
        <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] overflow-hidden">
          <div className="md:hidden divide-y divide-[var(--nx-border)]">
            {report.map((r) => (
              <div key={r.student_id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-[var(--nx-text-primary)] truncate">
                      {r.full_name}
                    </p>
                    <p className="text-xs text-[var(--nx-text-secondary)] truncate">{r.email}</p>
                  </div>
                  <span className="text-xs font-bold text-[var(--nx-text-primary)] shrink-0">
                    {r.percentage}%
                  </span>
                </div>
                <div className="w-full h-2 bg-[var(--nx-elevated)] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      r.percentage >= 75 ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                    }`}
                    style={{ width: `${r.percentage}%` }}
                  />
                </div>
                <div className="grid grid-cols-4 gap-1.5 text-center text-xs">
                  <div className="bg-emerald-500/15 border border-emerald-500/30 rounded-lg py-1.5 text-[#10B981] font-semibold">
                    P: {r.present}
                  </div>
                  <div className="bg-amber-500/15 border border-amber-500/30 rounded-lg py-1.5 text-[#F59E0B] font-semibold">
                    L: {r.late}
                  </div>
                  <div className="bg-rose-500/15 border border-rose-500/30 rounded-lg py-1.5 text-[#F43F5E] font-semibold">
                    A: {r.absent}
                  </div>
                  <div className="bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-lg py-1.5 text-[var(--nx-text-primary)] font-semibold">
                    All: {r.total}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--nx-border)] bg-[var(--nx-elevated)] text-xs font-semibold text-[var(--nx-text-secondary)] uppercase">
                  <th className="py-3.5 px-4">Student</th>
                  <th className="py-3.5 px-4">Present</th>
                  <th className="py-3.5 px-4">Late</th>
                  <th className="py-3.5 px-4">Absent</th>
                  <th className="py-3.5 px-4">Total Classes</th>
                  <th className="py-3.5 px-4">Percentage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--nx-border)] text-sm">
                {report.map((r) => (
                  <tr key={r.student_id} className="hover:bg-[var(--nx-elevated)]/60">
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-[var(--nx-text-primary)]">
                        {r.full_name}
                      </p>
                      <p className="text-xs text-[var(--nx-text-secondary)]">{r.email}</p>
                    </td>
                    <td className="py-3.5 px-4 text-[#10B981] font-medium">
                      {r.present}
                    </td>
                    <td className="py-3.5 px-4 text-[#F59E0B] font-medium">
                      {r.late}
                    </td>
                    <td className="py-3.5 px-4 text-[#F43F5E] font-medium">
                      {r.absent}
                    </td>
                    <td className="py-3.5 px-4 text-[var(--nx-text-secondary)]">{r.total}</td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <div className="w-24 h-2 bg-[var(--nx-elevated)] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              r.percentage >= 75
                                ? 'bg-[#10B981]'
                                : 'bg-[#F59E0B]'
                            }`}
                            style={{ width: `${r.percentage}%` }}
                          />
                        </div>
                        <span className="text-xs font-semibold text-[var(--nx-text-primary)]">
                          {r.percentage}%
                        </span>
                      </div>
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
