'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'react-toastify';
import {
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
import NexoraLogo from '@/components/common/NexoraLogo';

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
    <div className="min-h-dvh bg-[var(--nx-bg-primary)] text-[var(--nx-text-primary)] flex flex-col pb-safe">
      <header className="sticky top-0 z-20 pt-safe bg-[var(--nx-bg-secondary)]/95 backdrop-blur-md border-b border-[var(--nx-border)] px-3 sm:px-8 min-h-16 flex items-center justify-between gap-2">
        <NexoraLogo size="sm" subtitle="Instructor Portal" />

        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <InstallButton compact />
          {selectedCourse &&
            courses.some((c) => c.id === selectedCourse.id) && (
              <button
                type="button"
                onClick={() => router.push('/teacher/dashboard')}
                className="nx-btn nx-btn-secondary px-2.5 sm:px-3.5 min-h-10 text-xs"
              >
                <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">
                  Back to Dashboard ({selectedCourse.course_code})
                </span>
                <span className="sm:hidden">{selectedCourse.course_code}</span>
              </button>
            )}
          <span className="hidden md:inline text-sm text-[var(--nx-text-secondary)]">
            Hi, <strong className="text-[var(--nx-text-primary)]">{user?.full_name}</strong>
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 min-h-10 rounded-xl text-xs font-semibold text-[#F43F5E] hover:bg-rose-500/10 transition-colors"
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
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--nx-text-primary)]">
              Choose Your Course
            </h1>
            <p className="text-sm text-[var(--nx-text-secondary)] mt-1">
              Select a programme below to open your NEXORA teaching workspace.
            </p>
          </div>

          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, course name, or category..."
              className="w-full pl-10 pr-4 py-2.5 nx-input text-sm"
            />
          </div>
        </div>

        {loading ? (
          <Loader text="Loading your assigned courses..." />
        ) : courses.length === 0 ? (
          <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] py-16 px-6 text-center max-w-lg mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)] border border-[var(--nx-pill-border)] flex items-center justify-center mx-auto mb-3">
              <BookOpen className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-semibold text-[var(--nx-text-primary)]">
              No Courses Assigned Yet
            </h2>
            <p className="text-sm text-[var(--nx-text-secondary)] mt-1.5">
              Your assigned courses will appear here. Please contact your
              administrator.
            </p>
          </div>
        ) : groupedCourses.length === 0 ? (
          <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] py-14 text-center">
            <BookOpen className="w-10 h-10 text-[var(--nx-text-secondary)]/50 mx-auto mb-2" />
            <p className="text-sm font-medium text-[var(--nx-text-primary)]">
              No matching assigned courses
            </p>
            <p className="text-xs text-[var(--nx-text-secondary)] mt-1">
              Try a different course code, title, or category keyword.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {groupedCourses.map(([category, items]) => {
              const barStyle =
                OFFICIAL_CATEGORY_BAR_STYLES[category] ||
                'bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[var(--nx-text-primary)]';

              return (
                <section key={category} className="space-y-4">
                  <div
                    className={`px-4 py-2.5 rounded-xl font-semibold text-base ${barStyle}`}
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
                          className={`group text-left bg-[var(--nx-card)] rounded-2xl border p-6 flex flex-col justify-between transition-all hover:shadow-xl hover:-translate-y-0.5 disabled:opacity-70 ${
                            isCurrent
                              ? 'border-[var(--nx-accent-text)] ring-2 ring-[var(--nx-accent-border)]'
                              : 'border-[var(--nx-border)] hover:border-[var(--nx-border-light)]'
                          }`}
                        >
                          <div>
                            <div className="h-36 w-full flex items-center justify-center mb-5 rounded-xl bg-white/95 p-2">
                              {course.thumbnail_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={getFileUrl(course.thumbnail_url) || ''}
                                  alt={course.course_code}
                                  className="max-h-full max-w-full object-contain"
                                />
                              ) : (
                                <div className="w-24 h-24 rounded-2xl bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)] flex items-center justify-center">
                                  <BookOpen className="w-10 h-10" />
                                </div>
                              )}
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <span className="text-lg font-bold text-[var(--nx-accent-text)] group-hover:text-[var(--nx-accent-text)] transition-colors">
                                {course.course_code}
                              </span>
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[#10B981] text-[11px] font-semibold">
                                <CheckCircle2 className="w-3 h-3" />
                                Assigned
                              </span>
                            </div>

                            <h3 className="text-sm font-semibold text-[var(--nx-text-primary)] mt-1.5 leading-snug">
                              {course.title}
                            </h3>

                            {course.description && (
                              <p className="text-xs text-[var(--nx-text-secondary)] mt-1.5 line-clamp-2 leading-relaxed">
                                {course.description}
                              </p>
                            )}

                            <div className="flex items-center gap-4 mt-3 text-[11px] text-[var(--nx-text-secondary)]">
                              <span className="inline-flex items-center gap-1">
                                <Users className="w-3.5 h-3.5 text-[var(--nx-accent-text)]" />
                                {course.student_count ?? 0} students
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Layers className="w-3.5 h-3.5 text-[var(--nx-accent-text)]" />
                                {course.module_count ?? 0} modules
                              </span>
                            </div>
                          </div>

                          <div className="mt-5 pt-3.5 border-t border-[var(--nx-border)] flex items-center justify-between text-xs font-semibold text-[var(--nx-accent-text)]">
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
