'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'react-toastify';
import {
  GraduationCap,
  Search,
  BookOpen,
  ArrowRight,
  LogOut,
  CheckCircle2,
  LayoutDashboard,
  Users,
  Layers,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { apiClient, extractErrorMessage, getFileUrl } from '@/lib/api/client';
import {
  groupOfficialCoursesByCategory,
  OFFICIAL_CATEGORY_BAR_STYLES,
} from '@/lib/courses/official-courses';
import { Course } from '@/types';
import ProtectedClientGuard from '@/components/common/ProtectedClientGuard';
import Loader from '@/components/common/Loader';
import InstallButton from '@/components/pwa/InstallButton';

function TeacherSelectCourseContent() {
  const { user, selectedCourse, selectCourse, logout } = useAuth();
  const router = useRouter();

  const [courses, setCourses] = useState<Course[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [openingId, setOpeningId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<Course[]>('/teacher/courses');
        if (active && res.success) setCourses(res.data || []);
      } catch (err) {
        if (active) {
          toast.error(
            extractErrorMessage(err, 'Failed to load assigned courses')
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const groupedCourses = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = courses.filter(
      (c) =>
        !query ||
        c.title.toLowerCase().includes(query) ||
        c.course_code.toLowerCase().includes(query) ||
        (c.category || '').toLowerCase().includes(query)
    );

    return groupOfficialCoursesByCategory(filtered);
  }, [courses, search]);

  const handleOpenDashboard = (course: Course) => {
    if (openingId) return;
    setOpeningId(course.id);
    selectCourse(course);
    toast.success(`Selected ${course.course_code}`);
    router.replace('/teacher/dashboard');
  };

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  return (
    <div className="min-h-dvh bg-slate-50 flex flex-col pb-safe">
      <header className="sticky top-0 z-20 pt-safe bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-8 min-h-16 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="font-bold text-slate-900 text-sm sm:text-base tracking-tight block leading-none truncate">
              EduSphere <span className="text-indigo-600">AI</span>
            </span>
            <span className="text-[10px] sm:text-[11px] font-medium text-slate-400 uppercase tracking-wider truncate block">
              Instructor Portal
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <InstallButton compact />
          {selectedCourse &&
            courses.some((c) => c.id === selectedCourse.id) && (
              <button
                type="button"
                onClick={() => router.push('/teacher/dashboard')}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 min-h-10 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition-colors"
              >
                <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">
                  Back to Dashboard ({selectedCourse.course_code})
                </span>
                <span className="sm:hidden">{selectedCourse.course_code}</span>
              </button>
            )}
          <span className="hidden md:inline text-sm text-slate-600">
            Hi, <strong className="text-slate-900">{user?.full_name}</strong>
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 min-h-10 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
            aria-label="Logout"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span className="hidden min-[380px]:inline">Logout</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
              Choose Your Course
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Select a programme below to open your personalized teaching
              dashboard.
            </p>
          </div>

          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, course name, or category..."
              className="w-full pl-10 pr-4 py-2.5 bg-white rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        </div>

        {loading ? (
          <Loader text="Loading your assigned courses..." />
        ) : courses.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 py-16 px-6 text-center max-w-lg mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-3">
              <BookOpen className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-semibold text-slate-900">
              No Courses Assigned Yet
            </h2>
            <p className="text-sm text-slate-500 mt-1.5">
              Your assigned courses will appear here. Please contact your
              administrator.
            </p>
          </div>
        ) : groupedCourses.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 py-14 text-center">
            <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-700">
              No matching assigned courses
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Try a different course code, title, or category keyword.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {groupedCourses.map(([category, items]) => {
              const barStyle =
                OFFICIAL_CATEGORY_BAR_STYLES[category] ||
                'bg-slate-200/80 text-slate-900';

              return (
                <section key={category} className="space-y-4">
                  <div
                    className={`px-4 py-2 rounded-lg font-semibold text-base ${barStyle}`}
                  >
                    {category}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {items.map((course) => {
                      const isCurrent = selectedCourse?.id === course.id;
                      const isBusy = openingId === course.id;

                      return (
                        <button
                          key={course.id}
                          type="button"
                          disabled={Boolean(openingId)}
                          onClick={() => handleOpenDashboard(course)}
                          className={`group text-left bg-white rounded-2xl border p-6 flex flex-col justify-between transition-all shadow-xs hover:shadow-md hover:-translate-y-0.5 disabled:opacity-70 ${
                            isCurrent
                              ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                              : 'border-slate-200/90 hover:border-indigo-300'
                          }`}
                        >
                          <div>
                            <div className="h-36 w-full flex items-center justify-center mb-5 rounded-xl bg-white p-2">
                              {course.thumbnail_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={getFileUrl(course.thumbnail_url) || ''}
                                  alt={course.course_code}
                                  className="max-h-full max-w-full object-contain"
                                />
                              ) : (
                                <div className="w-24 h-24 rounded-2xl bg-indigo-50 text-indigo-500 flex items-center justify-center">
                                  <BookOpen className="w-10 h-10" />
                                </div>
                              )}
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <span className="text-lg font-bold text-indigo-800 group-hover:text-indigo-600 transition-colors">
                                {course.course_code}
                              </span>
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                                <CheckCircle2 className="w-3 h-3" />
                                Assigned
                              </span>
                            </div>

                            <h3 className="text-sm font-semibold text-slate-900 mt-1.5 leading-snug">
                              {course.title}
                            </h3>

                            {course.description && (
                              <p className="text-xs text-slate-500 mt-1.5 line-clamp-2 leading-relaxed">
                                {course.description}
                              </p>
                            )}

                            <div className="flex items-center gap-4 mt-3 text-[11px] text-slate-500">
                              <span className="inline-flex items-center gap-1">
                                <Users className="w-3.5 h-3.5 text-slate-400" />
                                {course.student_count ?? 0} students
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Layers className="w-3.5 h-3.5 text-slate-400" />
                                {course.module_count ?? 0} modules
                              </span>
                            </div>
                          </div>

                          <div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-indigo-600">
                            <span>
                              {isBusy
                                ? 'Opening Dashboard...'
                                : isCurrent
                                  ? 'Currently Selected — Open Dashboard'
                                  : 'Open Dashboard'}
                            </span>
                            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

export default function TeacherSelectCoursePage() {
  return (
    <ProtectedClientGuard allowedRoles={['teacher']}>
      <TeacherSelectCourseContent />
    </ProtectedClientGuard>
  );
}
