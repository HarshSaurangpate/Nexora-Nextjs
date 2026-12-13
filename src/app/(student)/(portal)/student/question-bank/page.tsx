'use client';

import React, { Suspense, useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'react-toastify';
import {
  HelpCircle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Zap,
  Award,
  Clock,
  Eye,
  AlertCircle,
  Layers,
  Upload,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import {
  Course,
  QbQuizAttemptSummary,
  QbQuizMode,
  QuestionBankItem,
  QuestionBankStats as StatsType,
  QuestionBankSubjectItem,
  QuestionSetItem,
} from '@/types';
import Loader from '@/components/common/Loader';
import EmptyState from '@/components/common/EmptyState';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import QuestionBankHeader from '@/components/student/question-bank/QuestionBankHeader';
import QuestionBankStats from '@/components/student/question-bank/QuestionBankStats';
import QuestionFilters, {
  QuestionFilterTab,
} from '@/components/student/question-bank/QuestionFilters';
import QuestionCard from '@/components/student/question-bank/QuestionCard';
import QuestionUploadModal from '@/components/student/question-bank/QuestionUploadModal';
import QuizConfigurationModal from '@/components/student/question-bank/QuizConfigurationModal';

interface QuestionBankApiData {
  course: {
    id: number;
    title: string;
    course_code: string;
    category: string | null;
  };
  subjects?: QuestionBankSubjectItem[];
  questions: QuestionBankItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  stats: StatsType;
  topics: string[];
  questionSets: QuestionSetItem[];
}

const DEFAULT_STATS: StatsType = {
  total_questions: 0,
  total_contributors: 0,
  total_quizzes_available: 0,
  my_questions: 0,
};

function QuestionBankPageContent() {
  const { user, selectedCourse } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlCourseId = searchParams.get('courseId') || '';
  const urlModuleId = searchParams.get('moduleId') || '';
  const urlAction = searchParams.get('action') || '';

  const [courses, setCourses] = useState<Course[]>([]);
  const [activeCourseId, setActiveCourseId] = useState<string>('');
  const [selectedModuleId, setSelectedModuleId] = useState<string>(urlModuleId);
  const [loadingCourses, setLoadingCourses] = useState(true);

  const [bankData, setBankData] = useState<QuestionBankApiData | null>(null);
  const [loadingBank, setLoadingBank] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);

  const [filterTab, setFilterTab] = useState<QuestionFilterTab>('all');
  const [selectedTopic, setSelectedTopic] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [uploadOpen, setUploadOpen] = useState(
    () => urlAction === 'upload'
  );
  const [quizConfigOpen, setQuizConfigOpen] = useState(
    () => urlAction === 'quiz'
  );
  const [startingQuiz, setStartingQuiz] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<QuestionBankItem | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  const [showHistory, setShowHistory] = useState(false);
  const [attempts, setAttempts] = useState<QbQuizAttemptSummary[]>([]);
  const [loadingAttempts, setLoadingAttempts] = useState(false);

  const [refreshTick, setRefreshTick] = useState(0);

  // Load enrolled courses and honor ?courseId=&moduleId= URL params (verified on backend)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<Course[]>('/courses/enrolled');
        if (active && res.success) {
          const list = res.data || [];
          setCourses(list);
          if (urlCourseId) {
            setActiveCourseId(urlCourseId);
          } else if (list.length > 0) {
            const preferred =
              selectedCourse?.id &&
              list.some((c) => c.id === selectedCourse.id)
                ? String(selectedCourse.id)
                : String(list[0].id);
            setActiveCourseId(preferred);
          }
          if (urlModuleId) {
            setSelectedModuleId(urlModuleId);
          }
        }
      } catch (err) {
        if (active) {
          toast.error(
            extractErrorMessage(err, 'Failed to load enrolled courses')
          );
        }
      } finally {
        if (active) setLoadingCourses(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedCourse?.id, urlCourseId, urlModuleId]);

  // Fetch Question Bank data when course, subject, filters, search, page, or refresh changes
  useEffect(() => {
    if (!activeCourseId) return;
    let active = true;
    (async () => {
      setLoadingBank(true);
      setAccessError(null);
      try {
        const params = new URLSearchParams({
          filter: filterTab,
          page: String(page),
          limit: '8',
        });
        if (selectedModuleId) params.set('moduleId', selectedModuleId);
        if (selectedTopic) params.set('topic', selectedTopic);
        if (search.trim()) params.set('search', search.trim());

        const res = await apiClient.get<QuestionBankApiData>(
          `/question-bank/${activeCourseId}?${params.toString()}`
        );
        if (active && res.success && res.data) {
          setBankData(res.data);
        }
      } catch (err) {
        if (active) {
          const msg = extractErrorMessage(
            err,
            'Failed to load course question bank'
          );
          setAccessError(msg);
          setBankData(null);
          toast.error(msg);
        }
      } finally {
        if (active) setLoadingBank(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [
    activeCourseId,
    selectedModuleId,
    filterTab,
    selectedTopic,
    search,
    page,
    refreshTick,
  ]);

  useEffect(() => {
    if (!showHistory || !activeCourseId || accessError) return;
    let active = true;
    (async () => {
      setLoadingAttempts(true);
      try {
        const res = await apiClient.get<QbQuizAttemptSummary[]>(
          `/question-bank/quizzes/my-attempts?courseId=${activeCourseId}`
        );
        if (active && res.success && res.data) {
          setAttempts(res.data);
        }
      } catch (err) {
        if (active) {
          toast.error(extractErrorMessage(err, 'Failed to load quiz attempts'));
        }
      } finally {
        if (active) setLoadingAttempts(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [showHistory, activeCourseId, accessError]);

  const updateRouteQuery = (cid: string, modId: string) => {
    const params = new URLSearchParams();
    params.set('courseId', cid);
    if (modId) params.set('moduleId', modId);
    router.replace(`/student/question-bank?${params.toString()}`);
  };

  const handleSelectCourse = (cid: string) => {
    setActiveCourseId(cid);
    setSelectedModuleId('');
    setSelectedTopic('');
    setPage(1);
    updateRouteQuery(cid, '');
  };

  const handleSelectSubject = (modId: string) => {
    setSelectedModuleId(modId);
    setSelectedTopic('');
    setPage(1);
    if (activeCourseId) {
      updateRouteQuery(activeCourseId, modId);
    }
  };

  const handleStartQuiz = async (config: {
    mode: QbQuizMode;
    questionCount: number;
    questionSetId?: number;
    topic?: string;
    instantFeedback: boolean;
  }) => {
    if (!activeCourseId) return;
    setStartingQuiz(true);
    try {
      const res = await apiClient.post<{
        attempt: QbQuizAttemptSummary;
      }>('/question-bank/quizzes/start', {
        courseId: Number(activeCourseId),
        moduleId: selectedModuleId ? Number(selectedModuleId) : undefined,
        mode: config.mode,
        questionCount: config.questionCount,
        questionSetId: config.questionSetId,
        topic: config.topic,
      });
      if (res.success && res.data?.attempt) {
        setQuizConfigOpen(false);
        const query = config.instantFeedback ? '?instant=1' : '';
        router.push(
          `/student/question-bank/quiz/${res.data.attempt.id}${query}`
        );
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to start quiz'));
    } finally {
      setStartingQuiz(false);
    }
  };

  const handleDeleteQuestion = async () => {
    if (!deleteTarget || !activeCourseId) return;
    setDeleting(true);
    try {
      await apiClient.delete(
        `/question-bank/${activeCourseId}/${deleteTarget.id}`
      );
      toast.success('Question deleted');
      setDeleteTarget(null);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete question'));
    } finally {
      setDeleting(false);
    }
  };

  if (loadingCourses) {
    return <Loader text="Loading Question Bank..." />;
  }

  if (courses.length === 0) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-slate-900">Question Bank</h1>
        <EmptyState
          icon={BookOpen}
          title="No Enrolled Courses Found"
          description="Enroll in a course first to view, contribute, and practice collaborative MCQ Question Bank sets."
          action={
            <Link
              href="/student/courses"
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-block"
            >
              Browse Courses
            </Link>
          }
        />
      </div>
    );
  }

  const subjects = bankData?.subjects || [];
  const stats = bankData?.stats || DEFAULT_STATS;
  const questions = bankData?.questions || [];
  const pagination = bankData?.pagination || {
    page: 1,
    limit: 8,
    total: 0,
    totalPages: 1,
  };
  const topics = bankData?.topics || [];
  const questionSets = bankData?.questionSets || [];
  const activeCourseObj =
    courses.find((c) => String(c.id) === activeCourseId) || courses[0];
  const activeSubjectObj = subjects.find(
    (s) => String(s.id) === selectedModuleId
  );

  return (
    <div className="space-y-6">
      <QuestionBankHeader
        courses={courses}
        selectedCourseId={
          courses.some((c) => String(c.id) === activeCourseId)
            ? activeCourseId
            : String(courses[0].id)
        }
        onCourseChange={handleSelectCourse}
        subjects={subjects}
        selectedModuleId={selectedModuleId}
        onSubjectChange={handleSelectSubject}
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        onOpenUpload={() => setUploadOpen(true)}
        onOpenQuizConfig={() => setQuizConfigOpen(true)}
        onToggleHistory={() => setShowHistory((h) => !h)}
        showHistory={showHistory}
        hasQuestions={stats.total_questions > 0 && !accessError}
      />

      {accessError ? (
        <div className="bg-[var(--nx-card)] rounded-2xl border border-rose-500/30 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#F43F5E] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-[var(--nx-text-primary)]">
                Course Access Restricted
              </h2>
              <p className="text-sm text-[var(--nx-text-secondary)] mt-0.5">{accessError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleSelectCourse(String(courses[0].id))}
            className="px-4 py-2 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs sm:text-sm font-semibold shrink-0 self-start sm:self-auto transition-colors"
          >
            Open My Enrolled Course
          </button>
        </div>
      ) : (
        <>
          {/* Subject Picker from Course Module Syllabus */}
          {subjects.length > 0 && !showHistory && (
            <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[var(--nx-text-primary)] flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-[#22D3EE]" />
                    Select Subject (Course Syllabus Modules)
                  </h2>
                  <p className="text-xs text-[var(--nx-text-secondary)] mt-0.5">
                    Choose a subject below to view questions or insert a{' '}
                    <code className="text-[#22D3EE]">.txt</code> question set into that subject.
                  </p>
                </div>
                {activeSubjectObj && (
                  <button
                    type="button"
                    onClick={() => setUploadOpen(true)}
                    className="px-3.5 py-1.5 rounded-xl bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 border border-[#8B5CF6]/30 text-[#A78BFA] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Insert into {activeSubjectObj.title.split(':')[0]}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSelectSubject('')}
                  className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                    !selectedModuleId
                      ? 'border-[#8B5CF6] bg-[#8B5CF6]/15 text-[var(--nx-text-primary)] ring-1 ring-[#8B5CF6]/30'
                      : 'border-[var(--nx-border)] bg-[var(--nx-elevated)] text-[var(--nx-text-secondary)] hover:border-[#8B5CF6]/40 hover:text-[var(--nx-text-primary)]'
                  }`}
                >
                  <span className="text-xs font-semibold">
                    All Syllabus Subjects
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--nx-card)] border border-[var(--nx-border)] text-[11px] font-bold text-[var(--nx-text-primary)]">
                    {subjects.reduce(
                      (sum, s) => sum + Number(s.question_count || 0),
                      0
                    )}{' '}
                    Qs
                  </span>
                </button>

                {subjects.map((subj) => {
                  const isSelected = String(subj.id) === selectedModuleId;
                  return (
                    <button
                      key={subj.id}
                      type="button"
                      onClick={() => handleSelectSubject(String(subj.id))}
                      className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'border-[#8B5CF6] bg-[#8B5CF6]/15 text-[var(--nx-text-primary)] ring-1 ring-[#8B5CF6]/30'
                          : 'border-[var(--nx-border)] bg-[var(--nx-elevated)] text-[var(--nx-text-secondary)] hover:border-[#8B5CF6]/40 hover:text-[var(--nx-text-primary)]'
                      }`}
                    >
                      <span className="text-xs font-semibold truncate">
                        {subj.module_number}. {subj.title}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                          subj.question_count > 0
                            ? 'bg-emerald-500/15 text-[#10B981] border border-emerald-500/30'
                            : 'bg-[var(--nx-card)] text-[var(--nx-text-secondary)] border border-[var(--nx-border)]'
                        }`}
                      >
                        {subj.question_count} Qs
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <QuestionBankStats stats={stats} />

          {showHistory ? (
            <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-lg font-bold text-[var(--nx-text-primary)]">
                  My Quiz Attempts ({attempts.length})
                </h2>
                <p className="text-xs text-[var(--nx-text-secondary)]">
                  Click &ldquo;View Review&rdquo; on any attempt to inspect your
                  answers and explanations.
                </p>
              </div>

              {loadingAttempts ? (
                <Loader text="Loading quiz attempts..." />
              ) : attempts.length === 0 ? (
                <EmptyState
                  icon={Award}
                  title="No quiz attempts yet"
                  description="Take a Practice, Quick, or Random quiz from this course Question Bank to track your scores."
                />
              ) : (
                <>
                  <div className="md:hidden space-y-3">
                    {attempts.map((att) => (
                      <div
                        key={att.id}
                        className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-elevated)] space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-semibold text-sm text-[var(--nx-text-primary)] capitalize block">
                              {att.quiz_mode} Quiz
                            </span>
                            {(att.subject_title || att.set_title) && (
                              <span className="block text-xs text-[var(--nx-text-secondary)] mt-0.5 break-words">
                                {att.subject_title || att.set_title}
                              </span>
                            )}
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-[#10B981] border border-emerald-500/30 text-xs font-semibold shrink-0">
                            {Number(att.percentage).toFixed(0)}%
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--nx-text-secondary)]">
                          <span className="font-semibold text-[#A78BFA]">
                            Score: {att.score} / {att.total_questions}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {att.time_taken}s
                          </span>
                          <span>
                            {att.submitted_at
                              ? new Date(att.submitted_at).toLocaleDateString()
                              : '-'}
                          </span>
                        </div>

                        <Link
                          href={`/student/question-bank/attempts/${att.id}`}
                          className="w-full min-h-10 px-3 rounded-xl bg-[#8B5CF6]/15 text-[#A78BFA] hover:bg-[#8B5CF6]/25 border border-[#8B5CF6]/30 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View Review
                        </Link>
                      </div>
                    ))}
                  </div>

                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--nx-border)] text-xs font-semibold text-[var(--nx-text-secondary)] uppercase">
                        <th className="py-3 px-4">Mode / Subject</th>
                        <th className="py-3 px-4">Score</th>
                        <th className="py-3 px-4">Percentage</th>
                        <th className="py-3 px-4">Time</th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--nx-border)] text-sm">
                      {attempts.map((att) => (
                        <tr key={att.id} className="hover:bg-[var(--nx-elevated)]/60">
                          <td className="py-3 px-4">
                            <span className="font-semibold text-[var(--nx-text-primary)] capitalize">
                              {att.quiz_mode} Quiz
                            </span>
                            {(att.subject_title || att.set_title) && (
                              <span className="block text-xs text-[var(--nx-text-secondary)]">
                                {att.subject_title || att.set_title}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-semibold text-[#A78BFA]">
                            {att.score} / {att.total_questions}
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-[#10B981] border border-emerald-500/30 text-xs font-semibold">
                              {Number(att.percentage).toFixed(0)}%
                            </span>
                          </td>
                          <td className="py-3 px-4 text-[var(--nx-text-secondary)] text-xs">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              {att.time_taken}s
                            </span>
                          </td>
                          <td className="py-3 px-4 text-[var(--nx-text-secondary)] text-xs">
                            {att.submitted_at
                              ? new Date(att.submitted_at).toLocaleString()
                              : '-'}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <Link
                              href={`/student/question-bank/attempts/${att.id}`}
                              className="px-3 py-1.5 rounded-lg bg-[#8B5CF6]/15 text-[#A78BFA] hover:bg-[#8B5CF6]/25 border border-[#8B5CF6]/30 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              View Review
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                </>
              )}
            </div>
          ) : (
            <>
              {questionSets.length > 0 && (
                <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[var(--nx-text-primary)] flex items-center gap-1.5">
                      <Zap className="w-4 h-4 text-[#10B981]" />
                      Quick Quiz Sets ({questionSets.length})
                    </h2>
                    <span className="text-xs text-[var(--nx-text-secondary)]">
                      Launch a 4-question uploaded set directly
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {questionSets.slice(0, 6).map((qs) => (
                      <button
                        key={qs.id}
                        type="button"
                        disabled={startingQuiz}
                        onClick={() =>
                          handleStartQuiz({
                            mode: 'quick',
                            questionCount: qs.question_count || 4,
                            questionSetId: qs.id,
                            instantFeedback: false,
                          })
                        }
                        className="px-3 py-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-elevated)] hover:border-emerald-500/40 hover:bg-emerald-500/10 text-left transition-colors"
                      >
                        <p className="text-xs font-semibold text-[var(--nx-text-primary)]">
                          {qs.title}
                        </p>
                        <p className="text-[11px] text-[var(--nx-text-secondary)]">
                          {qs.question_count} Qs
                          {qs.subject_title ? ` • ${qs.subject_title}` : ''} •
                          by {qs.uploader_name}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <QuestionFilters
                filterTab={filterTab}
                onFilterTabChange={(tab) => {
                  setFilterTab(tab);
                  setPage(1);
                }}
                topics={topics}
                selectedTopic={selectedTopic}
                onTopicChange={(t) => {
                  setSelectedTopic(t);
                  setPage(1);
                }}
                totalMatching={pagination.total}
              />

              {loadingBank ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {[1, 2, 3, 4].map((skeleton) => (
                    <div
                      key={skeleton}
                      className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5 h-52 animate-pulse space-y-3"
                    >
                      <div className="h-4 w-24 bg-[var(--nx-elevated)] rounded" />
                      <div className="h-5 w-3/4 bg-[var(--nx-elevated)] rounded" />
                      <div className="grid grid-cols-2 gap-2 pt-2">
                        <div className="h-9 bg-[var(--nx-elevated)] rounded-xl" />
                        <div className="h-9 bg-[var(--nx-elevated)] rounded-xl" />
                        <div className="h-9 bg-[var(--nx-elevated)] rounded-xl" />
                        <div className="h-9 bg-[var(--nx-elevated)] rounded-xl" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : questions.length === 0 ? (
                <EmptyState
                  icon={HelpCircle}
                  title={
                    activeSubjectObj
                      ? `No questions in "${activeSubjectObj.title}" yet`
                      : 'No questions in this view yet'
                  }
                  description={
                    activeSubjectObj
                      ? 'Click "Insert Questions (.TXT)" to upload a 4-question .txt set for this subject.'
                      : 'Be the first in this course to insert a standardized 4-question .txt set for everyone to study and practice.'
                  }
                  action={
                    <button
                      type="button"
                      onClick={() => setUploadOpen(true)}
                      className="px-4 py-2 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold transition-colors"
                    >
                      Insert Questions (.TXT)
                    </button>
                  }
                />
              ) : (
                <>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {questions.map((q) => (
                      <QuestionCard
                        key={q.id}
                        question={q}
                        currentUserId={user?.id || 0}
                        onDelete={(target) => setDeleteTarget(target)}
                      />
                    ))}
                  </div>

                  {pagination.totalPages > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <p className="text-xs text-[var(--nx-text-secondary)]">
                        Page {pagination.page} of {pagination.totalPages} (
                        {pagination.total} total)
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={pagination.page <= 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          className="px-3.5 min-h-10 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-elevated)] text-xs font-medium text-[var(--nx-text-primary)] disabled:opacity-40 inline-flex items-center gap-1"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                          Previous
                        </button>
                        <button
                          type="button"
                          disabled={pagination.page >= pagination.totalPages}
                          onClick={() =>
                            setPage((p) =>
                              Math.min(pagination.totalPages, p + 1)
                            )
                          }
                          className="px-3.5 min-h-10 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-elevated)] text-xs font-medium text-[var(--nx-text-primary)] disabled:opacity-40 inline-flex items-center gap-1"
                        >
                          Next
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </>
      )}

      <QuestionUploadModal
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        courses={courses}
        defaultCourseId={
          courses.some((c) => String(c.id) === activeCourseId)
            ? activeCourseId
            : String(courses[0].id)
        }
        defaultModuleId={selectedModuleId}
        defaultSubjects={subjects}
        onUploaded={(cid, modId) => {
          setActiveCourseId(cid);
          setSelectedModuleId(modId);
          setFilterTab('all');
          setPage(1);
          setRefreshTick((t) => t + 1);
          updateRouteQuery(cid, modId);
        }}
      />

      <QuizConfigurationModal
        isOpen={quizConfigOpen}
        onClose={() => setQuizConfigOpen(false)}
        courseTitle={`${activeCourseObj.course_code} — ${activeCourseObj.title}`}
        selectedSubjectTitle={activeSubjectObj?.title ?? null}
        totalQuestions={stats.total_questions}
        topics={topics}
        questionSets={questionSets}
        starting={startingQuiz}
        onStartQuiz={handleStartQuiz}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteQuestion}
        loading={deleting}
        title="Delete Question"
        message="Are you sure you want to delete this question you uploaded from the course Question Bank?"
        confirmText="Delete"
      />
    </div>
  );
}

export default function StudentQuestionBankPage() {
  return (
    <Suspense fallback={<Loader text="Loading Question Bank..." />}>
      <QuestionBankPageContent />
    </Suspense>
  );
}
