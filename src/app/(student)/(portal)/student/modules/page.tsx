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
import { apiClient, extractErrorMessage, getFileUrl } from '@/lib/api/client';
import { Course, CourseModule } from '@/types';
import Loader from '@/components/common/Loader';
import EmptyState from '@/components/common/EmptyState';

export default function StudentModulesPage() {
  const { selectedCourse } = useAuth();
  const [enrolledCourses, setEnrolledCourses] = useState<Course[]>([]);
  const [activeCourseId, setActiveCourseId] = useState(
    selectedCourse?.id ? String(selectedCourse.id) : ''
  );
  const [modules, setModules] = useState<CourseModule[]>([]);
  const [openIds, setOpenIds] = useState<Record<number, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [loadingModules, setLoadingModules] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiClient.get<Course[]>('/courses/enrolled');
        if (res.success) {
          const list = res.data || [];
          setEnrolledCourses(list);
          if (!selectedCourse?.id && list.length > 0) {
            setActiveCourseId(String(list[0].id));
          }
        }
      } catch (err) {
        toast.error(
          extractErrorMessage(err, 'Failed to load enrolled courses')
        );
      } finally {
        setLoading(false);
      }
    })();
  }, [selectedCourse?.id]);

  useEffect(() => {
    if (!activeCourseId) return;
    let active = true;
    (async () => {
      setLoadingModules(true);
      try {
        const res = await apiClient.get<CourseModule[]>(
          `/courses/${activeCourseId}/modules`
        );
        if (active && res.success) {
          const list = res.data || [];
          setModules(list);
          if (list.length > 0) {
            setOpenIds({ [list[0].id]: true });
          } else {
            setOpenIds({});
          }
        }
      } catch (err) {
        if (active) {
          toast.error(extractErrorMessage(err, 'Failed to load course modules'));
        }
      } finally {
        if (active) setLoadingModules(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeCourseId]);

  const toggleModule = (id: number) => {
    setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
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
              onChange={(e) => setActiveCourseId(e.target.value)}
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
            className="px-3.5 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] hover:border-[#8B5CF6]/50 text-xs font-semibold text-[var(--nx-text-primary)] inline-flex items-center gap-1.5"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#22D3EE]" />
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
              <BookOpen className="w-6 h-6 text-[#8B5CF6]" />
            )}
          </div>
          <div>
            <span className="px-2.5 py-0.5 rounded-lg bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 text-[#A78BFA] text-xs font-bold">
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
          {modules.map((mod) => {
            const isOpen = Boolean(openIds[mod.id]);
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
                    <span className="w-9 h-9 rounded-xl bg-[#8B5CF6] text-white text-sm font-bold flex items-center justify-center shrink-0">
                      {mod.module_number}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-[var(--nx-text-primary)] truncate">
                        {mod.title}
                      </h3>
                      {mod.duration_hours && (
                        <span className="inline-flex items-center gap-1 text-xs text-[var(--nx-text-secondary)] mt-0.5">
                          <Clock className="w-3.5 h-3.5 text-[#22D3EE]" />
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
                    <p className="text-xs font-semibold text-[#22D3EE] uppercase tracking-wider mb-2">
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
