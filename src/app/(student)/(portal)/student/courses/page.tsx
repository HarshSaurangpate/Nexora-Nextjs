'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { toast } from 'react-toastify';
import {
  BookOpen,
  Search,
  Users,
  UserCheck,
  ArrowUpRight,
} from 'lucide-react';
import { apiClient, extractErrorMessage, getFileUrl } from '@/lib/api/client';
import { Course } from '@/types';
import Loader from '@/components/common/Loader';
import EmptyState from '@/components/common/EmptyState';

export default function StudentCoursesPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [tab, setTab] = useState<'enrolled' | 'browse'>('enrolled');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<number | null>(null);

  const fetchCourses = async () => {
    try {
      const res = await apiClient.get<Course[]>('/courses');
      if (res.success) setCourses(res.data || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load courses'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<Course[]>('/courses');
        if (active && res.success) setCourses(res.data || []);
      } catch (err) {
        if (active) {
          toast.error(extractErrorMessage(err, 'Failed to load courses'));
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleEnroll = async (courseId: number) => {
    setProcessingId(courseId);
    try {
      await apiClient.post(`/courses/${courseId}/enroll`);
      toast.success('Enrolled in course successfully!');
      fetchCourses();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Enrollment failed'));
    } finally {
      setProcessingId(null);
    }
  };

  const handleUnenroll = async (courseId: number) => {
    setProcessingId(courseId);
    try {
      await apiClient.delete(`/courses/${courseId}/enroll`);
      toast.success('Unenrolled from course');
      fetchCourses();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to unenroll'));
    } finally {
      setProcessingId(null);
    }
  };

  const displayed = courses
    .filter((c) => (tab === 'enrolled' ? Number(c.is_enrolled) > 0 : true))
    .filter(
      (c) =>
        c.title.toLowerCase().includes(search.toLowerCase()) ||
        c.course_code.toLowerCase().includes(search.toLowerCase()) ||
        (c.category || '').toLowerCase().includes(search.toLowerCase())
    );

  if (loading) return <Loader text="Loading courses..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">Courses</h1>
          <p className="text-sm text-[var(--nx-text-secondary)] mt-0.5">
            Access your enrolled courses or discover new ones to join
          </p>
        </div>

        <div className="inline-flex bg-[var(--nx-card)] p-1 rounded-xl border border-[var(--nx-border)] self-start">
          <button
            type="button"
            onClick={() => setTab('enrolled')}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              tab === 'enrolled'
                ? 'bg-[#8B5CF6] text-white'
                : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]'
            }`}
          >
            My Courses
          </button>
          <button
            type="button"
            onClick={() => setTab('browse')}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              tab === 'browse'
                ? 'bg-[#8B5CF6] text-white'
                : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]'
            }`}
          >
            Browse All
          </button>
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search courses..."
          className="w-full pl-10 pr-4 py-2.5 nx-input text-sm"
        />
      </div>

      {displayed.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={
            tab === 'enrolled'
              ? 'No enrolled courses yet'
              : 'No courses available'
          }
          description={
            tab === 'enrolled'
              ? 'Switch to "Browse All" to find and enroll in courses.'
              : 'No courses match your search.'
          }
          action={
            tab === 'enrolled' && (
              <button
                type="button"
                onClick={() => setTab('browse')}
                className="px-4 py-2 bg-[#8B5CF6] text-white text-sm font-medium rounded-xl hover:bg-[#7C3AED]"
              >
                Browse Courses
              </button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {displayed.map((c) => {
            const enrolled = Number(c.is_enrolled) > 0;
            return (
              <div
                key={c.id}
                className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] overflow-hidden flex flex-col hover:border-[#8B5CF6]/50 transition-colors"
              >
                <div className="h-36 bg-white/95 border-b border-[var(--nx-border)] relative flex items-center justify-center p-3">
                  {c.thumbnail_url ? (
                    <img
                      src={getFileUrl(c.thumbnail_url) || ''}
                      alt={c.title}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <BookOpen className="w-10 h-10 text-[#8B5CF6]" />
                  )}
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-[#0B1020]/90 text-[#22D3EE] text-xs font-semibold">
                    {c.course_code}
                  </span>
                  {enrolled && (
                    <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-[#10B981] text-white text-[11px] font-semibold inline-flex items-center gap-1">
                      <UserCheck className="w-3 h-3" /> Enrolled
                    </span>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  <h3 className="text-base font-semibold text-[var(--nx-text-primary)] line-clamp-1">
                    {c.title}
                  </h3>
                  <p className="text-xs text-[#22D3EE] font-medium mt-0.5">
                    Instructor: {c.teacher_name}
                  </p>
                  <p className="text-sm text-[var(--nx-text-secondary)] mt-2 line-clamp-2 flex-1">
                    {c.description || 'No description provided.'}
                  </p>

                  <div className="flex items-center justify-between pt-4 mt-4 border-t border-[var(--nx-border)]">
                    <span className="inline-flex items-center gap-1 text-xs text-[var(--nx-text-secondary)]">
                      <Users className="w-3.5 h-3.5" /> {c.student_count || 0}{' '}
                      students
                    </span>

                    <div className="flex items-center gap-2">
                      {enrolled ? (
                        <>
                          <button
                            type="button"
                            disabled={processingId === c.id}
                            onClick={() => handleUnenroll(c.id)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--nx-text-secondary)] hover:text-[#F43F5E] hover:bg-rose-500/10"
                          >
                            Drop
                          </button>
                          <Link
                            href={`/student/courses/${c.id}`}
                            className="px-3 py-1.5 rounded-lg bg-[#8B5CF6]/15 text-[#A78BFA] hover:bg-[#8B5CF6]/25 border border-[#8B5CF6]/30 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            Open <ArrowUpRight className="w-3.5 h-3.5" />
                          </Link>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={processingId === c.id}
                          onClick={() => handleEnroll(c.id)}
                          className="px-3.5 py-1.5 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold disabled:opacity-60"
                        >
                          {processingId === c.id ? 'Enrolling...' : 'Enroll Now'}
                        </button>
                      )}
                    </div>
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
