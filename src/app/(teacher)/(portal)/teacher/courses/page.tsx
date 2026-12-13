'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'react-toastify';
import {
  BookOpen,
  Users,
  Search,
  ArrowUpRight,
  ArrowRight,
  CheckCircle2,
  LayoutDashboard,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { apiClient, extractErrorMessage, getFileUrl } from '@/lib/api/client';
import { Course } from '@/types';
import Loader from '@/components/common/Loader';
import EmptyState from '@/components/common/EmptyState';

export default function TeacherCoursesPage() {
  const { selectedCourse, selectCourse } = useAuth();
  const router = useRouter();
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<Course[]>('/courses');
        if (active && res.success) setCourses(res.data || []);
      } catch (err) {
        if (active) {
          toast.error(extractErrorMessage(err, 'Failed to load assigned courses'));
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleOpenDashboard = (course: Course) => {
    selectCourse(course);
    toast.success(`Switched teaching context to ${course.course_code}`);
    router.push('/teacher/dashboard');
  };

  const filtered = courses.filter(
    (c) =>
      c.title.toLowerCase().includes(search.toLowerCase()) ||
      c.course_code.toLowerCase().includes(search.toLowerCase()) ||
      (c.category || '').toLowerCase().includes(search.toLowerCase())
  );

  if (loading) return <Loader text="Loading assigned courses..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">
            Assigned Courses
          </h1>
          <p className="text-sm text-[var(--nx-text-secondary)] mt-0.5">
            Access courses assigned to you, manage enrolled students and
            modules, or switch your teaching dashboard
          </p>
        </div>
        <Link
          href="/teacher/select-course"
          className="px-4 py-2.5 bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 border border-[#8B5CF6]/30 text-[#A78BFA] text-sm font-semibold rounded-xl inline-flex items-center gap-2 transition-colors self-start sm:self-auto"
        >
          <LayoutDashboard className="w-4 h-4" />
          Choose Course View
        </Link>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search assigned courses by title, code, or category..."
          className="nx-input w-full pl-10 pr-4 py-2.5 rounded-xl text-sm"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={search ? 'No matching courses' : 'No Courses Assigned Yet'}
          description={
            search
              ? 'Try adjusting your search query.'
              : 'Your assigned courses will appear here. Please contact your administrator.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((course) => {
            const isActive = selectedCourse?.id === course.id;
            return (
              <div
                key={course.id}
                className={`bg-[var(--nx-card)] rounded-2xl border overflow-hidden flex flex-col transition-colors ${
                  isActive
                    ? 'border-[#8B5CF6] ring-2 ring-[#8B5CF6]/20'
                    : 'border-[var(--nx-border)] hover:border-[#8B5CF6]/40'
                }`}
              >
                <div className="h-36 bg-white/95 border-b border-[var(--nx-border)] relative overflow-hidden flex items-center justify-center p-3">
                  {course.thumbnail_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={getFileUrl(course.thumbnail_url) || ''}
                      alt={course.title}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <BookOpen className="w-10 h-10 text-[#8B5CF6]" />
                  )}
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-[#0B1020]/90 text-[#A78BFA] border border-[#8B5CF6]/30 text-xs font-semibold shadow-2xs">
                    {course.course_code}
                  </span>
                  {course.category && (
                    <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-[#0B1020]/85 text-[#F8FAFC] text-[11px] font-medium">
                      {course.category}
                    </span>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-[#10B981] border border-emerald-500/30 text-[11px] font-semibold">
                      <CheckCircle2 className="w-3 h-3" />
                      Assigned
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--nx-text-secondary)]">
                      <Users className="w-3.5 h-3.5 text-[#22D3EE]" />
                      {course.student_count || 0} students
                    </span>
                  </div>

                  <h3 className="text-base font-semibold text-[var(--nx-text-primary)] line-clamp-2">
                    {course.title}
                  </h3>
                  <p className="text-sm text-[var(--nx-text-secondary)] mt-1.5 line-clamp-2 flex-1">
                    {course.description || 'No description provided.'}
                  </p>

                  <div className="flex items-center justify-between gap-2 pt-4 mt-4 border-t border-[var(--nx-border)]">
                    <Link
                      href={`/teacher/courses/${course.id}`}
                      className="px-3 py-1.5 rounded-lg bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[var(--nx-text-primary)] hover:border-[#8B5CF6]/40 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                    >
                      Details <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>

                    <button
                      type="button"
                      onClick={() => handleOpenDashboard(course)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#8B5CF6] text-white hover:bg-[#7C3AED] text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                    >
                      {isActive ? 'Current Dashboard' : 'Open Dashboard'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
