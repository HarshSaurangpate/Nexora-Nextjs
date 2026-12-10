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
          <h1 className="text-2xl font-bold text-slate-900">Courses</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Access your enrolled courses or discover new ones to join
          </p>
        </div>

        <div className="inline-flex bg-white p-1 rounded-xl border border-slate-200 self-start">
          <button
            type="button"
            onClick={() => setTab('enrolled')}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              tab === 'enrolled'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            My Courses
          </button>
          <button
            type="button"
            onClick={() => setTab('browse')}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              tab === 'browse'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Browse All
          </button>
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search courses..."
          className="w-full pl-10 pr-4 py-2.5 bg-white rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
                className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700"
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
                className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden flex flex-col hover:shadow-sm transition-shadow"
              >
                <div className="h-36 bg-white border-b border-slate-100 relative flex items-center justify-center p-3">
                  {c.thumbnail_url ? (
                    <img
                      src={getFileUrl(c.thumbnail_url) || ''}
                      alt={c.title}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <BookOpen className="w-10 h-10 text-indigo-300" />
                  )}
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-white/95 text-indigo-700 text-xs font-semibold">
                    {c.course_code}
                  </span>
                  {enrolled && (
                    <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold inline-flex items-center gap-1">
                      <UserCheck className="w-3 h-3" /> Enrolled
                    </span>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  <h3 className="text-base font-semibold text-slate-900 line-clamp-1">
                    {c.title}
                  </h3>
                  <p className="text-xs text-indigo-600 font-medium mt-0.5">
                    Instructor: {c.teacher_name}
                  </p>
                  <p className="text-sm text-slate-500 mt-2 line-clamp-2 flex-1">
                    {c.description || 'No description provided.'}
                  </p>

                  <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-100">
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500">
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
                            className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-red-600 hover:bg-red-50"
                          >
                            Drop
                          </button>
                          <Link
                            href={`/student/courses/${c.id}`}
                            className="px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            Open <ArrowUpRight className="w-3.5 h-3.5" />
                          </Link>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={processingId === c.id}
                          onClick={() => handleEnroll(c.id)}
                          className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-60"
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
