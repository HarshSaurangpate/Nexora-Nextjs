'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { toast } from 'react-toastify';
import {
  ArrowLeft,
  BookOpen,
  User,
  Mail,
  FileText,
  Link as LinkIcon,
  ExternalLink,
  CheckCircle2,
  ClipboardList,
  Layers,
  Clock,
  ChevronDown,
  ChevronUp,
  HelpCircle,
} from 'lucide-react';
import { apiClient, extractErrorMessage, getFileUrl } from '@/lib/api/client';
import { Assignment, Course, CourseModule, Quiz, StudyMaterial } from '@/types';
import Loader from '@/components/common/Loader';

export default function StudentCourseDetailsPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [course, setCourse] = useState<Course | null>(null);
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [modules, setModules] = useState<CourseModule[]>([]);
  const [openModuleId, setOpenModuleId] = useState<number | null>(null);
  const [courseAssignments, setCourseAssignments] = useState<Assignment[]>([]);
  const [courseQuizzes, setCourseQuizzes] = useState<Quiz[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [cRes, mRes, modRes, aRes, qRes] = await Promise.all([
          apiClient.get<Course>(`/courses/${id}`),
          apiClient
            .get<StudyMaterial[]>(`/materials?course_id=${id}`)
            .catch(() => ({ success: false, data: [] as StudyMaterial[] })),
          apiClient
            .get<CourseModule[]>(`/courses/${id}/modules`)
            .catch(() => ({ success: false, data: [] as CourseModule[] })),
          apiClient
            .get<Assignment[]>('/assignments')
            .catch(() => ({ success: false, data: [] as Assignment[] })),
          apiClient
            .get<Quiz[]>('/quizzes')
            .catch(() => ({ success: false, data: [] as Quiz[] })),
        ]);
        if (cRes.success && cRes.data) setCourse(cRes.data);
        if (mRes.success && mRes.data) setMaterials(mRes.data);
        if (modRes.success && modRes.data) {
          setModules(modRes.data);
          if (modRes.data.length > 0) setOpenModuleId(modRes.data[0].id);
        }
        if (aRes.success && aRes.data) {
          setCourseAssignments(
            aRes.data.filter((a) => String(a.course_id) === String(id))
          );
        }
        if (qRes.success && qRes.data) {
          setCourseQuizzes(
            qRes.data.filter((q) => String(q.course_id) === String(id))
          );
        }
      } catch (err) {
        toast.error(extractErrorMessage(err, 'Failed to load course details'));
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  if (loading) return <Loader text="Loading course..." />;
  if (!course) {
    return (
      <div className="text-center py-12 bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)]">
        <p className="text-[var(--nx-text-secondary)]">
          Course not found or you are not authorized.
        </p>
        <Link
          href="/student/courses"
          className="text-[var(--nx-accent-text)] text-sm font-medium mt-2 inline-block hover:underline"
        >
          Back to Courses
        </Link>
      </div>
    );
  }

  const completedAssignments = courseAssignments.filter((a) =>
    Boolean(a.submission_id)
  ).length;
  const completedQuizzes = courseQuizzes.filter((q) =>
    Boolean(q.is_completed)
  ).length;
  const totalTasks = courseAssignments.length + courseQuizzes.length;
  const progressPct =
    totalTasks > 0
      ? Math.round(
          ((completedAssignments + completedQuizzes) / totalTasks) * 100
        )
      : 100;

  return (
    <div className="space-y-6">
      <Link
        href="/student/courses"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--nx-text-secondary)] hover:text-[var(--nx-accent-text)] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Courses
      </Link>

      <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-6 sm:p-8 flex flex-col md:flex-row gap-6">
        <div className="w-full md:w-56 h-36 rounded-xl bg-white/95 border border-[var(--nx-border)] p-3 overflow-hidden flex items-center justify-center shrink-0">
          {course.thumbnail_url ? (
            <img
              src={getFileUrl(course.thumbnail_url) || ''}
              alt={course.title}
              className="max-h-full max-w-full object-contain"
            />
          ) : (
            <BookOpen className="w-12 h-12 text-[var(--nx-accent-text)]" />
          )}
        </div>

        <div className="flex-1">
          <div className="flex flex-wrap gap-2 mb-2">
            <span className="px-2.5 py-0.5 rounded-lg bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)] border border-[var(--nx-pill-border)] text-xs font-semibold">
              {course.course_code}
            </span>
            {course.category && (
              <span className="px-2.5 py-0.5 rounded-lg bg-[var(--nx-elevated)] text-[var(--nx-text-secondary)] border border-[var(--nx-border)] text-xs font-medium">
                {course.category}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">{course.title}</h1>
          <p className="text-sm text-[var(--nx-text-secondary)] mt-2 leading-relaxed">
            {course.description || 'No description provided.'}
          </p>

          <div className="mt-4 max-w-md">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-secondary)] mb-1">
              <span>Course Progress</span>
              <span className="text-[var(--nx-text-primary)]">{progressPct}%</span>
            </div>
            <div className="w-full h-2 bg-[var(--nx-elevated)] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#506375] rounded-full transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 mt-4 pt-4 border-t border-[var(--nx-border)] text-xs text-[var(--nx-text-secondary)]">
            <div className="flex flex-wrap items-center gap-5">
              <span className="inline-flex items-center gap-1.5">
                <User className="w-4 h-4 text-[var(--nx-accent-text)]" />
                Instructor: <strong className="text-[var(--nx-text-primary)]">{course.teacher_name}</strong>
              </span>
              {course.teacher_email && (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-4 h-4 text-[var(--nx-text-secondary)]" />
                  {course.teacher_email}
                </span>
              )}
            </div>
            <Link
              href={`/student/question-bank?courseId=${course.id}`}
              className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-[#10B981] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              Course Question Bank
            </Link>
          </div>
        </div>
      </div>

      {/* Course Modules & Syllabus */}
      <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-[var(--nx-text-primary)] flex items-center gap-2">
            <Layers className="w-5 h-5 text-[var(--nx-accent-text)]" />
            Modules & Syllabus ({modules.length})
          </h2>
          <Link
            href="/student/modules"
            className="text-xs font-medium text-[var(--nx-accent-text)] hover:underline"
          >
            Open Full View
          </Link>
        </div>
        {modules.length === 0 ? (
          <p className="text-sm text-[var(--nx-text-secondary)] py-6 text-center border border-dashed border-[var(--nx-border)] rounded-xl">
            No syllabus modules added for this course yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {modules.map((mod) => {
              const isOpen = openModuleId === mod.id;
              return (
                <div
                  key={mod.id}
                  className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-elevated)] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenModuleId(isOpen ? null : mod.id)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--nx-card)]/50 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-[#506375] text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {mod.module_number}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--nx-text-primary)] truncate">
                          {mod.title}
                        </p>
                        {mod.duration_hours && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--nx-text-secondary)]">
                            <Clock className="w-3 h-3 text-[var(--nx-accent-text)]" />
                            {mod.duration_hours}
                          </span>
                        )}
                      </div>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-[var(--nx-text-secondary)] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[var(--nx-text-secondary)] shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 pt-2 border-t border-[var(--nx-border)] bg-[var(--nx-card)] text-sm text-[var(--nx-text-secondary)] whitespace-pre-line leading-relaxed">
                      {mod.syllabus_content}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Course Assignments & Quizzes Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-[var(--nx-text-primary)] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
              Assignments ({completedAssignments}/{courseAssignments.length})
            </h2>
            <Link
              href="/student/assignments"
              className="text-xs font-medium text-[var(--nx-accent-text)] hover:underline"
            >
              View All
            </Link>
          </div>
          {courseAssignments.length === 0 ? (
            <p className="text-xs text-[var(--nx-text-secondary)] py-4">
              No assignments for this course.
            </p>
          ) : (
            <div className="space-y-2">
              {courseAssignments.map((a) => (
                <div
                  key={a.id}
                  className="p-3 rounded-xl bg-[var(--nx-elevated)] border border-[var(--nx-border)] flex items-center justify-between text-sm"
                >
                  <span className="font-medium text-[var(--nx-text-primary)] truncate pr-2">
                    {a.title}
                  </span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full shrink-0 ${
                      a.submission_id
                        ? 'bg-emerald-500/15 text-[#10B981]'
                        : 'bg-amber-500/15 text-[#F59E0B]'
                    }`}
                  >
                    {a.submission_id ? 'Submitted' : 'Pending'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-[var(--nx-text-primary)] flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[var(--nx-accent-text)]" />
              Quizzes ({completedQuizzes}/{courseQuizzes.length})
            </h2>
            <Link
              href="/student/quizzes"
              className="text-xs font-medium text-[var(--nx-accent-text)] hover:underline"
            >
              View All
            </Link>
          </div>
          {courseQuizzes.length === 0 ? (
            <p className="text-xs text-[var(--nx-text-secondary)] py-4">
              No published quizzes for this course.
            </p>
          ) : (
            <div className="space-y-2">
              {courseQuizzes.map((q) => (
                <div
                  key={q.id}
                  className="p-3 rounded-xl bg-[var(--nx-elevated)] border border-[var(--nx-border)] flex items-center justify-between text-sm"
                >
                  <span className="font-medium text-[var(--nx-text-primary)] truncate pr-2">
                    {q.title}
                  </span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full shrink-0 ${
                      q.is_completed
                        ? 'bg-emerald-500/15 text-[#10B981]'
                        : 'bg-[var(--nx-accent-soft)] text-[var(--nx-accent-text)]'
                    }`}
                  >
                    {q.is_completed
                      ? `${q.obtained_marks}/${q.max_marks}`
                      : `${q.duration_minutes}m`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Study Materials */}
      <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-6">
        <h2 className="text-lg font-semibold text-[var(--nx-text-primary)] mb-4">
          Course Study Materials
        </h2>
        {materials.length === 0 ? (
          <p className="text-sm text-[var(--nx-text-secondary)] py-6 text-center border border-dashed border-[var(--nx-border)] rounded-xl">
            No study materials uploaded for this course yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {materials.map((m) => (
              <div
                key={m.id}
                className="p-4 rounded-xl bg-[var(--nx-elevated)] border border-[var(--nx-border)] hover:border-[var(--nx-border-light)] transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center gap-2">
                    {m.material_type === 'link' ||
                    m.material_type === 'video' ? (
                      <LinkIcon className="w-4 h-4 text-[var(--nx-accent-text)]" />
                    ) : (
                      <FileText className="w-4 h-4 text-[var(--nx-accent-text)]" />
                    )}
                    <h3 className="text-sm font-semibold text-[var(--nx-text-primary)]">
                      {m.title}
                    </h3>
                  </div>
                  {m.topic && (
                    <p className="text-xs text-[var(--nx-text-secondary)] mt-1">
                      Topic: {m.topic}
                    </p>
                  )}
                  {m.description && (
                    <p className="text-xs text-[var(--nx-text-secondary)] mt-1.5">
                      {m.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between mt-3 pt-3 border-t border-[var(--nx-border)] text-xs">
                  <span className="uppercase text-[var(--nx-text-secondary)] font-medium">
                    {m.material_type}
                  </span>
                  <div className="flex gap-3">
                    {m.file_url && (
                      <a
                        href={getFileUrl(m.file_url) || '#'}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[var(--nx-accent-text)] font-semibold hover:underline inline-flex items-center gap-1"
                      >
                        Download / Open <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {m.external_link && (
                      <a
                        href={m.external_link}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[var(--nx-accent-text)] font-semibold hover:underline inline-flex items-center gap-1"
                      >
                        Open Link <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
