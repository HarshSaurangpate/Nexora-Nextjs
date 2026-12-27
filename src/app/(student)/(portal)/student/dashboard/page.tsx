'use client';

import { Suspense, useEffect } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { toast } from 'react-toastify';
import {
  BookOpen,
  Clock,
  CheckCircle2,
  ClipboardList,
  CalendarCheck,
  Bot,
  ArrowLeftRight,
  ArrowUpRight,
  Layers,
  HelpCircle,
  Upload,
  PlayCircle,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { extractErrorMessage, getFileUrl } from '@/lib/api/client';
import { useStudentDashboardQuery } from '@/hooks/queries/useNexoraQueries';
import Loader from '@/components/common/Loader';

const StudentDashboardCharts = dynamic(
  () => import('@/components/dashboard/StudentDashboardCharts'),
  {
    ssr: false,
    loading: () => (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="h-72 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-card)] animate-pulse" />
        <div className="h-72 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-card)] animate-pulse" />
      </div>
    ),
  }
);

export default function StudentDashboardPage() {
  const { user, selectedCourse } = useAuth();
  const router = useRouter();

  const { data, isLoading, isError, error } = useStudentDashboardQuery(
    user?.id,
    selectedCourse?.id
  );

  useEffect(() => {
    if (!selectedCourse) {
      router.replace('/student/select-course');
    }
  }, [selectedCourse, router]);

  useEffect(() => {
    if (isError && !data) {
      toast.error(extractErrorMessage(error, 'Failed to load dashboard'));
    }
  }, [isError, data, error]);

  if (!selectedCourse) {
    return <Loader text="Redirecting to course selection..." />;
  }

  if (isLoading && !data) return <Loader text="Loading student dashboard..." />;

  const stats = data?.stats;
  const qbStats = data?.qb_stats ?? null;
  const attendanceBreakdown = (data?.attendance_breakdown || []).filter(
    (d) => d.value > 0
  );
  const quizPerformance = data?.quiz_performance || [];
  const courseProgress = data?.course_progress || [];
  const recentActivities = data?.recent_activities || [];

  const assignmentCompletionData = [
    { name: 'Completed', value: stats?.completed_assignments ?? 0 },
    { name: 'Pending', value: stats?.pending_assignments ?? 0 },
  ].filter((d) => d.value > 0);

  const cards = [
    {
      label: 'Enrolled Courses',
      value: stats?.enrolled_courses ?? 0,
      icon: BookOpen,
      color: 'bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)]',
      to: '/student/courses',
    },
    {
      label: 'Pending Assignments',
      value: stats?.pending_assignments ?? 0,
      icon: Clock,
      color: 'bg-amber-500/15 text-[#F59E0B]',
      to: '/student/assignments',
    },
    {
      label: 'Completed Assignments',
      value: stats?.completed_assignments ?? 0,
      icon: CheckCircle2,
      color: 'bg-emerald-500/15 text-[#10B981]',
      to: '/student/submissions',
    },
    {
      label: 'Upcoming Quizzes',
      value: stats?.upcoming_quizzes ?? 0,
      icon: ClipboardList,
      color: 'bg-[var(--nx-accent-soft)] text-[var(--nx-accent-text)]',
      to: '/student/quizzes',
    },
    {
      label: 'Attendance',
      value: `${stats?.attendance_percentage ?? 100}%`,
      icon: CalendarCheck,
      color: 'bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)]',
      to: '/student/attendance',
    },
    {
      label: 'Question Bank',
      value: qbStats?.total_questions ?? 0,
      icon: HelpCircle,
      color: 'bg-teal-500/15 text-teal-300',
      to: `/student/question-bank?courseId=${selectedCourse.id}`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">
            Student Dashboard
          </h1>
          <p className="text-sm text-[var(--nx-text-secondary)] mt-0.5">
            Track your course progress, assignments, quizzes, and attendance
          </p>
        </div>
        <Link
          href="/student/ai-chat"
          className="nx-btn nx-btn-ai px-4 py-2.5 text-sm self-start sm:self-auto"
        >
          <Bot className="w-4 h-4 text-[var(--nx-accent-text)]" />
          Ask NEXORA AI
        </Link>
      </div>

      {/* Selected Course Hero Banner */}
      <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-pill-border)] p-5 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="w-24 h-16 rounded-xl bg-white/95 border border-[var(--nx-border)] p-1.5 flex items-center justify-center shrink-0">
            {selectedCourse.thumbnail_url ? (
              <img
                src={getFileUrl(selectedCourse.thumbnail_url) || ''}
                alt={selectedCourse.course_code}
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <BookOpen className="w-7 h-7 text-[var(--nx-accent-text)]" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-lg bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)] border border-[var(--nx-pill-border)] text-xs font-bold">
                {selectedCourse.course_code}
              </span>
              {selectedCourse.category && (
                <span className="px-2.5 py-0.5 rounded-lg bg-[var(--nx-elevated)] text-[var(--nx-text-secondary)] border border-[var(--nx-border)] text-xs font-medium">
                  {selectedCourse.category}
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-[var(--nx-text-primary)] mt-1">
              {selectedCourse.title}
            </h2>
            {selectedCourse.teacher_name && (
              <p className="text-xs text-[var(--nx-text-secondary)] mt-0.5">
                Instructor:{' '}
                <span className="font-medium text-[var(--nx-text-primary)]">
                  {selectedCourse.teacher_name}
                </span>
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-center">
          <Link
            href="/student/modules"
            className="nx-btn nx-btn-primary px-3.5 py-2 text-xs"
          >
            <Layers className="w-3.5 h-3.5" />
            Modules & Syllabus
          </Link>
          <Link
            href="/student/question-bank"
            className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-[#10B981] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Question Bank
          </Link>
          <Link
            href={`/student/courses/${selectedCourse.id}`}
            className="px-3.5 py-2 rounded-xl bg-[var(--nx-accent-soft)] hover:bg-[var(--nx-accent-soft-hover)] border border-[var(--nx-accent-border)] text-[var(--nx-accent-text)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            Course Materials <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
          <Link
            href="/student/select-course"
            className="nx-btn nx-btn-secondary px-3.5 py-2 text-xs"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            Switch Course
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.to}
              className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] hover:border-[var(--nx-border-light)] p-5 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--nx-text-secondary)]">
                  {card.label}
                </span>
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center ${card.color}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-[var(--nx-text-primary)] mt-3">
                {card.value}
              </p>
            </Link>
          );
        })}
      </div>

      {/* Collaborative Question Bank Section */}
      <div className="bg-[var(--nx-card)] rounded-2xl border border-emerald-500/30 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-[#10B981] flex items-center justify-center shrink-0">
            <HelpCircle className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-[var(--nx-text-primary)]">
                Collaborative Question Bank
              </h2>
              <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/15 text-[#10B981] border border-emerald-500/30 text-xs font-semibold">
                {selectedCourse.course_code}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--nx-text-secondary)] mt-0.5">
              Upload 4-question <code className="text-[var(--nx-accent-text)]">.txt</code> sets, study peer MCQs, and
              launch Practice, Quick, or Random quizzes.
            </p>
            <div className="flex flex-wrap items-center gap-4 mt-2.5 text-xs text-[var(--nx-text-secondary)]">
              <span>
                <strong className="text-[var(--nx-text-primary)]">{qbStats?.total_questions ?? 0}</strong> Questions
              </span>
              <span>
                <strong className="text-[var(--nx-text-primary)]">{qbStats?.total_contributors ?? 0}</strong> Contributors
              </span>
              <span>
                <strong className="text-[var(--nx-text-primary)]">{qbStats?.total_quizzes_available ?? 0}</strong> Quizzes
              </span>
              <span>
                <strong className="text-[var(--nx-text-primary)]">{qbStats?.my_questions ?? 0}</strong> Added by Me
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href={`/student/question-bank?courseId=${selectedCourse.id}`}
            className="nx-btn nx-btn-secondary px-4 py-2 text-xs sm:text-sm"
          >
            <HelpCircle className="w-4 h-4 text-[var(--nx-accent-text)]" />
            Open Question Bank
          </Link>
          <Link
            href={`/student/question-bank?courseId=${selectedCourse.id}&action=upload`}
            className="nx-btn nx-btn-primary px-4 py-2 text-xs sm:text-sm"
          >
            <Upload className="w-4 h-4" />
            Insert Questions
          </Link>
          {(qbStats?.total_questions ?? 0) > 0 && (
            <Link
              href={`/student/question-bank?courseId=${selectedCourse.id}&action=quiz`}
              className="nx-btn nx-btn-success px-4 py-2 text-xs sm:text-sm"
            >
              <PlayCircle className="w-4 h-4" />
              Take Quiz
            </Link>
          )}
        </div>
      </div>

      <Suspense
        fallback={
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="h-72 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-card)] animate-pulse" />
            <div className="h-72 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-card)] animate-pulse" />
          </div>
        }
      >
        <StudentDashboardCharts
          courseProgress={courseProgress}
          quizPerformance={quizPerformance}
          assignmentCompletionData={assignmentCompletionData}
          attendanceBreakdown={attendanceBreakdown}
          recentActivities={recentActivities}
        />
      </Suspense>
    </div>
  );
}
