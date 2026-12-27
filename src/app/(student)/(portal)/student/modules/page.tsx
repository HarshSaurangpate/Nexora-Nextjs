'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { toast } from 'react-toastify';
import {
  Layers,
  Clock,
  ChevronDown,
  ChevronUp,
  BookOpen,
  ArrowLeftRight,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { extractErrorMessage, getFileUrl } from '@/lib/api/client';
import {
  useCourseModulesQuery,
  useEnrolledCoursesQuery,
} from '@/hooks/queries/useNexoraQueries';
import Loader from '@/components/common/Loader';
import EmptyState from '@/components/common/EmptyState';

export default function StudentModulesPage() {
  const { user, selectedCourse } = useAuth();
  const [manualCourseId, setManualCourseId] = useState<string>('');
  const [openOverrides, setOpenOverrides] = useState<Record<number, boolean>>(
    {}
  );

  const {
    data: enrolledCourses = [],
    isLoading: loading,
    isError: enrolledError,
    error: enrolledErrObj,
  } = useEnrolledCoursesQuery(user?.id);

  const activeCourseId =
    manualCourseId ||
    (selectedCourse?.id ? String(selectedCourse.id) : '') ||
    (enrolledCourses[0]?.id ? String(enrolledCourses[0].id) : '');

  useEffect(() => {
    if (enrolledError && enrolledCourses.length === 0) {
      toast.error(
        extractErrorMessage(enrolledErrObj, 'Failed to load enrolled courses')
      );
    }
  }, [enrolledError, enrolledErrObj, enrolledCourses.length]);

  const {
    data: modules = [],
    isLoading: loadingModules,
    isError: modulesError,
    error: modulesErrObj,
  } = useCourseModulesQuery(
    user?.id,
    activeCourseId ? Number(activeCourseId) : null
  );

  useEffect(() => {
    if (modulesError && modules.length === 0) {
      toast.error(
        extractErrorMessage(modulesErrObj, 'Failed to load course modules')
      );
    }
  }, [modulesError, modulesErrObj, modules.length]);

  const toggleModule = (id: number) => {
    const defaultOpen = modules[0]?.id === id;
    setOpenOverrides((prev) => ({
      ...prev,
      [id]: !(prev[id] ?? defaultOpen),
    }));
  };

  if (loading) return <Loader text="Loading course modules..." />;

  const activeCourse =
    enrolledCourses.find((c) => String(c.id) === String(activeCourseId)) ||
    selectedCourse;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">
            Modules & Syllabus
          </h1>
          <p className="text-sm text-[var(--nx-text-secondary)] mt-0.5">
            Explore module-by-module curriculum and syllabus topics for your
            selected course
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {enrolledCourses.length > 0 && (
            <select
              value={activeCourseId}
              onChange={(e) => {
                setManualCourseId(e.target.value);
                setOpenOverrides({});
              }}
              className="px-3.5 py-2 nx-input text-sm font-medium"
            >
              {enrolledCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.course_code} — {c.title}
                </option>
              ))}
            </select>
          )}
          <Link
            href="/student/select-course"
            className="nx-btn nx-btn-secondary px-3.5 py-2 text-xs"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--nx-accent-text)]" />
            Switch Course
          </Link>
        </div>
      </div>

      {activeCourse && (
        <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5 flex items-center gap-4">
          <div className="w-20 h-14 rounded-xl bg-white/95 border border-[var(--nx-border)] p-1.5 flex items-center justify-center shrink-0">
            {activeCourse.thumbnail_url ? (
              <img
                src={getFileUrl(activeCourse.thumbnail_url) || ''}
                alt={activeCourse.course_code}
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <BookOpen className="w-6 h-6 text-[var(--nx-accent-text)]" />
            )}
          </div>
          <div>
            <span className="px-2.5 py-0.5 rounded-lg bg-[var(--nx-pill-bg)] border border-[var(--nx-pill-border)] text-[var(--nx-accent-text)] text-xs font-bold">
              {activeCourse.course_code}
            </span>
            <h2 className="text-base font-bold text-[var(--nx-text-primary)] mt-1">
              {activeCourse.title}
            </h2>
          </div>
        </div>
      )}

      {loadingModules ? (
        <Loader text="Loading syllabus modules..." />
      ) : modules.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No modules added yet"
          description="The syllabus modules for this course have not been added yet."
        />
      ) : (
        <div className="space-y-3">
          {modules.map((mod, idx) => {
            const isOpen = openOverrides[mod.id] ?? idx === 0;
            return (
              <div
                key={mod.id}
                className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleModule(mod.id)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-[var(--nx-elevated)]/50 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[#506375] text-white text-sm font-bold flex items-center justify-center shrink-0">
                      {mod.module_number}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-[var(--nx-text-primary)] truncate">
                        {mod.title}
                      </h3>
                      {mod.duration_hours && (
                        <span className="inline-flex items-center gap-1 text-xs text-[var(--nx-text-secondary)] mt-0.5">
                          <Clock className="w-3.5 h-3.5 text-[var(--nx-accent-text)]" />
                          {mod.duration_hours}
                        </span>
                      )}
                    </div>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="w-5 h-5 text-[var(--nx-text-secondary)] shrink-0" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-[var(--nx-text-secondary)] shrink-0" />
                  )}
                </button>

                {isOpen && (
                  <div className="px-5 pb-5 pt-2 border-t border-[var(--nx-border)] bg-[var(--nx-bg-secondary)]/60">
                    <p className="text-xs font-semibold text-[var(--nx-accent-text)] uppercase tracking-wider mb-2">
                      Syllabus & Topics
                    </p>
                    <div className="text-sm text-[var(--nx-text-secondary)] whitespace-pre-line leading-relaxed">
                      {mod.syllabus_content}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
