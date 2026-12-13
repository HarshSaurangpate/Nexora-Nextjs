'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { toast } from 'react-toastify';
import {
  Users,
  UserCheck,
  BookOpen,
  Layers,
  Search,
  Eye,
  GraduationCap,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { apiClient, extractErrorMessage, getFileUrl } from '@/lib/api/client';
import { useAuth } from '@/contexts/AuthContext';
import {
  TeacherStudentDashboardStats,
  TeacherStudentDirectoryItem,
} from '@/types';
import Loader from '@/components/common/Loader';
import EmptyState from '@/components/common/EmptyState';

interface AssignedCourseOption {
  id: number;
  course_code: string;
  title: string;
  category: string | null;
  student_count: number;
}

interface DirectoryApiResponse {
  assigned_courses: AssignedCourseOption[];
  stats: TeacherStudentDashboardStats;
  students: TeacherStudentDirectoryItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function TeacherStudentManagementPage() {
  const { selectedCourse } = useAuth();
  const [courseFilter, setCourseFilter] = useState<string>(
    selectedCourse?.id ? String(selectedCourse.id) : ''
  );
  const manualCourseSelect = useRef(false);

  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [accountStatus, setAccountStatus] = useState<'all' | 'verified' | 'unverified'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'name_asc' | 'name_desc' | 'id_asc'>('newest');
  const [page, setPage] = useState(1);

  const [assignedCourses, setAssignedCourses] = useState<AssignedCourseOption[]>([]);
  const [stats, setStats] = useState<TeacherStudentDashboardStats>({
    total_students: 0,
    active_students: 0,
    total_assigned_courses: 0,
    total_enrollments: 0,
  });
  const [students, setStudents] = useState<TeacherStudentDirectoryItem[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 12,
    total: 0,
    total_pages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Debounce search query cleanly
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Sync courseFilter when selectedCourse hydrates if user hasn't picked manually
  useEffect(() => {
    if (selectedCourse?.id && !manualCourseSelect.current) {
      Promise.resolve().then(() => {
        setCourseFilter(String(selectedCourse.id));
      });
    }
  }, [selectedCourse?.id]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const params = new URLSearchParams();
        if (courseFilter) params.append('course_id', courseFilter);
        if (searchQuery) params.append('search', searchQuery);
        if (accountStatus !== 'all') params.append('account_status', accountStatus);
        params.append('sort', sortBy);
        params.append('page', String(page));
        params.append('limit', '12');

        const res = await apiClient.get<DirectoryApiResponse>(
          `/teacher/students?${params.toString()}`
        );
        if (!active) return;

        if (res.success && res.data) {
          setErrorMsg(null);
          setAssignedCourses(res.data.assigned_courses || []);
          setStats(res.data.stats);
          setStudents(res.data.students || []);
          setPagination(res.data.pagination);
        }
      } catch (err) {
        if (!active) return;
        const msg = extractErrorMessage(err, 'Failed to load student directory');
        setErrorMsg(msg);
        toast.error(msg);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [courseFilter, searchQuery, accountStatus, sortBy, page]);

  const activeCourseObj = assignedCourses.find(
    (c) => String(c.id) === String(courseFilter)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#22D3EE] mb-1">
            <Users className="w-3.5 h-3.5" />
            <span>Student Management</span>
            {activeCourseObj?.course_code && (
              <span className="px-2 py-0.5 rounded-full bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30">
                {activeCourseObj.course_code}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">
            Student Directory
          </h1>
          <p className="text-sm text-[var(--nx-text-secondary)] mt-0.5">
            {activeCourseObj
              ? `Viewing students enrolled in ${activeCourseObj.course_code} — ${activeCourseObj.title}`
              : 'View registered students, enrollment relationships, and academic performance across your assigned courses.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={courseFilter}
            onChange={(e) => {
              manualCourseSelect.current = true;
              setLoading(true);
              setCourseFilter(e.target.value);
              setPage(1);
            }}
            className="nx-input px-3.5 py-2.5 rounded-xl text-sm font-medium"
            aria-label="Filter directory by assigned course"
          >
            <option value="">All Assigned Courses</option>
            {assignedCourses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.course_code ? `${c.course_code} — ${c.title}` : c.title} (
                {c.student_count})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Dashboard Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--nx-text-secondary)] uppercase">
              Total Students
            </p>
            <Users className="w-4 h-4 text-[#A78BFA]" />
          </div>
          <p className="text-2xl font-bold text-[var(--nx-text-primary)] mt-1">
            {stats.total_students}
          </p>
          <p className="text-[11px] text-[var(--nx-text-secondary)] mt-0.5">
            Deduplicated across selected scope
          </p>
        </div>

        <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--nx-text-secondary)] uppercase">
              Active Students
            </p>
            <UserCheck className="w-4 h-4 text-[#10B981]" />
          </div>
          <p className="text-2xl font-bold text-[#10B981] mt-1">
            {stats.active_students}
          </p>
          <p className="text-[11px] text-[var(--nx-text-secondary)] mt-0.5">
            Email verified accounts
          </p>
        </div>

        <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--nx-text-secondary)] uppercase">
              Assigned Courses
            </p>
            <BookOpen className="w-4 h-4 text-[#22D3EE]" />
          </div>
          <p className="text-2xl font-bold text-[var(--nx-text-primary)] mt-1">
            {stats.total_assigned_courses}
          </p>
          <p className="text-[11px] text-[var(--nx-text-secondary)] mt-0.5">
            Official courses you teach
          </p>
        </div>

        <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--nx-text-secondary)] uppercase">
              Course Enrollments
            </p>
            <Layers className="w-4 h-4 text-[#F59E0B]" />
          </div>
          <p className="text-2xl font-bold text-[#A78BFA] mt-1">
            {stats.total_enrollments}
          </p>
          <p className="text-[11px] text-[var(--nx-text-secondary)] mt-0.5">
            Active enrollments in scope
          </p>
        </div>
      </div>

      {/* Search, Status & Sort Toolbar */}
      <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by student name, ID, or email..."
            className="nx-input w-full pl-10 pr-4 py-2.5 rounded-xl text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={accountStatus}
            onChange={(e) => {
              setLoading(true);
              setAccountStatus(
                e.target.value as 'all' | 'verified' | 'unverified'
              );
              setPage(1);
            }}
            className="nx-input px-3 py-2 rounded-xl text-xs font-semibold"
            aria-label="Filter by account status"
          >
            <option value="all">All Account Statuses</option>
            <option value="verified">Active / Verified</option>
            <option value="unverified">Pending Verification</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => {
              setLoading(true);
              setSortBy(
                e.target.value as 'newest' | 'name_asc' | 'name_desc' | 'id_asc'
              );
              setPage(1);
            }}
            className="nx-input px-3 py-2 rounded-xl text-xs font-semibold"
            aria-label="Sort students"
          >
            <option value="newest">Newest Enrolled</option>
            <option value="name_asc">Name (A → Z)</option>
            <option value="name_desc">Name (Z → A)</option>
            <option value="id_asc">Student ID (Ascending)</option>
          </select>
        </div>
      </div>

      {/* Student Directory Table */}
      {loading ? (
        <Loader text="Loading enrolled students..." />
      ) : errorMsg ? (
        <div className="bg-rose-500/15 border border-rose-500/30 rounded-2xl p-6 text-center text-sm text-[#F43F5E]">
          {errorMsg}
        </div>
      ) : students.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No Enrolled Students Found"
          description={
            searchQuery
              ? 'No students matched your search criteria in your assigned courses.'
              : 'Students enrolled in your assigned courses will appear here once they enroll.'
          }
        />
      ) : (
        <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl overflow-hidden">
          <div className="md:hidden divide-y divide-[var(--nx-border)]">
            {students.map((st) => {
              const avatarSrc = getFileUrl(st.avatar_url);
              const enrollDate = st.latest_enrolled_at || st.first_enrolled_at;
              return (
                <div key={st.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {avatarSrc ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={avatarSrc}
                          alt={st.full_name}
                          className="w-10 h-10 rounded-full object-cover border border-[var(--nx-border)] shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-[#8B5CF6]/20 text-[#A78BFA] border border-[#8B5CF6]/30 font-bold text-xs flex items-center justify-center shrink-0">
                          {getInitials(st.full_name)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-[var(--nx-text-primary)] truncate">
                          {st.full_name}
                        </p>
                        <p className="text-xs text-[var(--nx-text-secondary)] truncate">
                          #{st.id} • {st.email}
                        </p>
                      </div>
                    </div>
                    {st.is_email_verified ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-[#10B981] border border-emerald-500/30 text-[11px] font-semibold shrink-0">
                        Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-[#F59E0B] border border-amber-500/30 text-[11px] font-semibold shrink-0">
                        Pending
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {st.enrolled_courses.map((c) => (
                      <span
                        key={c.course_id}
                        className="px-2 py-0.5 rounded-full bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30 text-[11px] font-semibold"
                      >
                        {c.course_code}
                      </span>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--nx-text-secondary)]">
                    <span>
                      Assignments: <strong className="text-[var(--nx-text-primary)]">{st.submitted_assignments}/{st.total_assignments}</strong> • Quizzes: {st.completed_quizzes} • Att: {st.attendance_percentage !== null ? `${st.attendance_percentage}%` : 'N/A'}
                    </span>
                    <span>
                      {enrollDate
                        ? `Enrolled ${new Date(enrollDate).toLocaleDateString()}`
                        : ''}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href={`/teacher/students/${st.id}${courseFilter ? `?course_id=${courseFilter}` : ''}`}
                      className="min-h-10 inline-flex items-center justify-center gap-1.5 px-3 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold rounded-xl transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" /> Profile
                    </Link>
                    <Link
                      href={`/teacher/students/${st.id}?tab=assignments${courseFilter ? `&course_id=${courseFilter}` : ''}`}
                      className="min-h-10 inline-flex items-center justify-center gap-1.5 px-3 bg-[var(--nx-elevated)] border border-[var(--nx-border)] hover:border-[#8B5CF6]/40 text-[var(--nx-text-primary)] text-xs font-semibold rounded-xl transition-colors"
                    >
                      <GraduationCap className="w-3.5 h-3.5" /> Records
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[var(--nx-elevated)] border-b border-[var(--nx-border)] text-xs font-semibold text-[var(--nx-text-secondary)] uppercase tracking-wider">
                  <th className="py-3.5 px-4">Student</th>
                  <th className="py-3.5 px-4">Student ID</th>
                  <th className="py-3.5 px-4">Enrolled Courses</th>
                  <th className="py-3.5 px-4">Enrollment Date</th>
                  <th className="py-3.5 px-4">Progress Snapshot</th>
                  <th className="py-3.5 px-4">Account Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--nx-border)] text-sm">
                {students.map((st) => {
                  const avatarSrc = getFileUrl(st.avatar_url);
                  const enrollDate = st.latest_enrolled_at || st.first_enrolled_at;
                  return (
                    <tr key={st.id} className="hover:bg-[var(--nx-elevated)]/60">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          {avatarSrc ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={avatarSrc}
                              alt={st.full_name}
                              className="w-10 h-10 rounded-full object-cover border border-[var(--nx-border)] shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-[#8B5CF6]/20 text-[#A78BFA] border border-[#8B5CF6]/30 font-bold text-xs flex items-center justify-center shrink-0">
                              {getInitials(st.full_name)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-[var(--nx-text-primary)] truncate">
                              {st.full_name}
                            </p>
                            <p className="text-xs text-[var(--nx-text-secondary)] truncate">
                              {st.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[var(--nx-text-primary)]">
                        #{st.id}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1.5">
                          {st.enrolled_courses.map((c) => (
                            <span
                              key={c.course_id}
                              title={c.title}
                              className="px-2.5 py-0.5 rounded-full bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30 text-xs font-semibold"
                            >
                              {c.course_code}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-xs text-[var(--nx-text-secondary)] whitespace-nowrap">
                        {enrollDate
                          ? new Date(enrollDate).toLocaleDateString()
                          : '—'}
                      </td>

                      <td className="py-3.5 px-4 text-xs text-[var(--nx-text-secondary)]">
                        <div>
                          Assignments:{' '}
                          <strong className="text-[var(--nx-text-primary)]">
                            {st.submitted_assignments}/{st.total_assignments}
                          </strong>
                        </div>
                        <div className="text-[var(--nx-text-secondary)]">
                          Quizzes: {st.completed_quizzes} • Att:{' '}
                          {st.attendance_percentage !== null
                            ? `${st.attendance_percentage}%`
                            : 'N/A'}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        {st.is_email_verified ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-[#10B981] border border-emerald-500/30 text-xs font-semibold">
                            <ShieldCheck className="w-3.5 h-3.5" /> Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-[#F59E0B] border border-amber-500/30 text-xs font-semibold">
                            <Clock className="w-3.5 h-3.5" /> Pending
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2 justify-end">
                          <Link
                            href={`/teacher/students/${st.id}${courseFilter ? `?course_id=${courseFilter}` : ''}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold rounded-xl transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" /> Profile
                          </Link>
                          <Link
                            href={`/teacher/students/${st.id}?tab=assignments${courseFilter ? `&course_id=${courseFilter}` : ''}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-[var(--nx-elevated)] border border-[var(--nx-border)] hover:border-[#8B5CF6]/40 text-[var(--nx-text-primary)] text-xs font-semibold rounded-xl transition-colors"
                          >
                            <GraduationCap className="w-3.5 h-3.5" /> Records
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Server-Side Pagination */}
          <div className="px-4 py-3 border-t border-[var(--nx-border)] bg-[var(--nx-elevated)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[var(--nx-text-secondary)]">
            <span>
              Page <strong className="text-[var(--nx-text-primary)]">{pagination.page}</strong> of{' '}
              <strong className="text-[var(--nx-text-primary)]">{pagination.total_pages}</strong> •{' '}
              <strong className="text-[var(--nx-text-primary)]">{pagination.total}</strong> student
              {pagination.total === 1 ? '' : 's'}
            </span>
            <div className="inline-flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => {
                  setLoading(true);
                  setPage((p) => Math.max(1, p - 1));
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-xl font-semibold text-[var(--nx-text-primary)] hover:border-[#8B5CF6]/40 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Previous
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.total_pages}
                onClick={() => {
                  setLoading(true);
                  setPage((p) => Math.min(pagination.total_pages, p + 1));
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-xl font-semibold text-[var(--nx-text-primary)] hover:border-[#8B5CF6]/40 disabled:opacity-40"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
