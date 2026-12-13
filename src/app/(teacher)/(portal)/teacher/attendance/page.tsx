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
          <h1 className="text-2xl font-bold text-slate-900">
            Attendance Management
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Mark daily attendance and inspect student attendance reports
          </p>
        </div>

        <div className="inline-flex bg-white p-1 rounded-xl border border-slate-200 self-start">
          <button
            type="button"
            onClick={() => setTab('mark')}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
              tab === 'mark'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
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
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            Course Report
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-wrap items-center gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">
            Select Course
          </label>
          <select
            value={selectedCourse}
            onChange={(e) => setSelectedCourse(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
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
            <label className="block text-xs font-medium text-slate-500 mb-1">
              Date
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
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
          <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
            <div className="md:hidden divide-y divide-slate-100">
              {students.map((st) => {
                const current = statusMap[st.id] || 'present';
                return (
                  <div key={st.id} className="p-4 space-y-2.5">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-900 truncate">
                        {st.full_name}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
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
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : s === 'absent'
                                  ? 'bg-red-600 text-white border-red-600'
                                  : 'bg-amber-500 text-white border-amber-500'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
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
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 uppercase">
                    <th className="py-3.5 px-4">Student</th>
                    <th className="py-3.5 px-4">Email</th>
                    <th className="py-3.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {students.map((st) => {
                    const current = statusMap[st.id] || 'present';
                    return (
                      <tr key={st.id} className="hover:bg-slate-50/50">
                        <td className="py-3.5 px-4 font-medium text-slate-800">
                          {st.full_name}
                        </td>
                        <td className="py-3.5 px-4 text-slate-500">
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
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : s === 'absent'
                                          ? 'bg-red-600 text-white border-red-600'
                                          : 'bg-amber-500 text-white border-amber-500'
                                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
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
            <div className="p-4 border-t border-slate-100 flex justify-end bg-slate-50/50">
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl inline-flex items-center gap-2 disabled:opacity-60"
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
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
          <div className="md:hidden divide-y divide-slate-100">
            {report.map((r) => (
              <div key={r.student_id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-slate-900 truncate">
                      {r.full_name}
                    </p>
                    <p className="text-xs text-slate-400 truncate">{r.email}</p>
                  </div>
                  <span className="text-xs font-bold text-slate-800 shrink-0">
                    {r.percentage}%
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      r.percentage >= 75 ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                    style={{ width: `${r.percentage}%` }}
                  />
                </div>
                <div className="grid grid-cols-4 gap-1.5 text-center text-xs">
                  <div className="bg-emerald-50 rounded-lg py-1.5 text-emerald-700 font-semibold">
                    P: {r.present}
                  </div>
                  <div className="bg-amber-50 rounded-lg py-1.5 text-amber-700 font-semibold">
                    L: {r.late}
                  </div>
                  <div className="bg-red-50 rounded-lg py-1.5 text-red-700 font-semibold">
                    A: {r.absent}
                  </div>
                  <div className="bg-slate-50 rounded-lg py-1.5 text-slate-700 font-semibold">
                    All: {r.total}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 uppercase">
                  <th className="py-3.5 px-4">Student</th>
                  <th className="py-3.5 px-4">Present</th>
                  <th className="py-3.5 px-4">Late</th>
                  <th className="py-3.5 px-4">Absent</th>
                  <th className="py-3.5 px-4">Total Classes</th>
                  <th className="py-3.5 px-4">Percentage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {report.map((r) => (
                  <tr key={r.student_id}>
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-slate-800">
                        {r.full_name}
                      </p>
                      <p className="text-xs text-slate-400">{r.email}</p>
                    </td>
                    <td className="py-3.5 px-4 text-emerald-700 font-medium">
                      {r.present}
                    </td>
                    <td className="py-3.5 px-4 text-amber-600 font-medium">
                      {r.late}
                    </td>
                    <td className="py-3.5 px-4 text-red-600 font-medium">
                      {r.absent}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">{r.total}</td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <div className="w-24 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              r.percentage >= 75
                                ? 'bg-emerald-500'
                                : 'bg-amber-500'
                            }`}
                            style={{ width: `${r.percentage}%` }}
                          />
                        </div>
                        <span className="text-xs font-semibold text-slate-700">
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
