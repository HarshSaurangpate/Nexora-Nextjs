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
          <h1 className="text-2xl font-bold text-slate-900">
            Assigned Courses
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Access courses assigned to you, manage enrolled students and
            modules, or switch your teaching dashboard
          </p>
        </div>
        <Link
          href="/teacher/select-course"
          className="px-4 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-sm font-semibold rounded-xl inline-flex items-center gap-2 transition-colors self-start sm:self-auto"
        >
          <LayoutDashboard className="w-4 h-4" />
          Choose Course View
        </Link>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search assigned courses by title, code, or category..."
          className="w-full pl-10 pr-4 py-2.5 bg-white rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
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
                className={`bg-white rounded-2xl border overflow-hidden flex flex-col hover:shadow-sm transition-shadow ${
                  isActive
                    ? 'border-indigo-400 ring-2 ring-indigo-500/15'
                    : 'border-slate-200/80'
                }`}
              >
                <div className="h-36 bg-white border-b border-slate-100 relative overflow-hidden flex items-center justify-center p-3">
                  {course.thumbnail_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={getFileUrl(course.thumbnail_url) || ''}
                      alt={course.title}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <BookOpen className="w-10 h-10 text-indigo-300" />
                  )}
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-white/95 text-indigo-700 text-xs font-semibold shadow-2xs">
                    {course.course_code}
                  </span>
                  {course.category && (
                    <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-slate-900/75 text-white text-[11px] font-medium">
                      {course.category}
                    </span>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                      <CheckCircle2 className="w-3 h-3" />
                      Assigned
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      {course.student_count || 0} students
                    </span>
                  </div>

                  <h3 className="text-base font-semibold text-slate-900 line-clamp-2">
                    {course.title}
                  </h3>
                  <p className="text-sm text-slate-500 mt-1.5 line-clamp-2 flex-1">
                    {course.description || 'No description provided.'}
                  </p>

                  <div className="flex items-center justify-between gap-2 pt-4 mt-4 border-t border-slate-100">
                    <Link
                      href={`/teacher/courses/${course.id}`}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                    >
                      Details <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>

                    <button
                      type="button"
                      onClick={() => handleOpenDashboard(course)}
                      className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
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
