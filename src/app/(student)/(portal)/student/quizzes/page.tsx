'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'react-toastify';
import {
  ClipboardList,
  Clock,
  Play,
  Award,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import { Quiz, QuizAnswer, QuizAttempt } from '@/types';
import Loader from '@/components/common/Loader';
import Modal from '@/components/common/Modal';
import EmptyState from '@/components/common/EmptyState';

interface StudentQuizResultModal {
  quiz: Quiz;
  attempt: QuizAttempt;
  answers: QuizAnswer[];
}

export default function StudentQuizzesPage() {
  const router = useRouter();
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loading, setLoading] = useState(true);

  const [resultModal, setResultModal] = useState<StudentQuizResultModal | null>(
    null
  );
  const [loadingResults, setLoadingResults] = useState(false);

  useEffect(() => {
    const fetchQuizzes = async () => {
      try {
        const res = await apiClient.get<Quiz[]>('/quizzes');
        if (res.success) setQuizzes(res.data || []);
      } catch (err) {
        toast.error(extractErrorMessage(err, 'Failed to load quizzes'));
      } finally {
        setLoading(false);
      }
    };
    fetchQuizzes();
  }, []);

  const handleViewResults = async (quiz: Quiz) => {
    setLoadingResults(true);
    try {
      const res = await apiClient.get<StudentQuizResultModal>(
        `/quizzes/${quiz.id}/results`
      );
      if (res.success && res.data) setResultModal(res.data);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to load quiz results'));
    } finally {
      setLoadingResults(false);
    }
  };

  if (loading) return <Loader text="Loading quizzes..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">Quizzes</h1>
        <p className="text-sm text-[var(--nx-text-secondary)] mt-0.5">
          Attempt published quizzes for your enrolled courses and review your
          performance
        </p>
      </div>

      {quizzes.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No quizzes available"
          description="Published quizzes from your enrolled courses will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {quizzes.map((q) => {
            const completed = Boolean(q.is_completed);
            const expired =
              Boolean(q.end_time) &&
              new Date() > new Date(q.end_time as string) &&
              !completed;

            return (
              <div
                key={q.id}
                className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30 text-xs font-semibold">
                      {q.course_title}
                    </span>
                    {completed ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-[#10B981] border border-emerald-500/30 text-xs font-medium">
                        Completed: {q.obtained_marks}/{q.max_marks}
                      </span>
                    ) : expired ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-rose-500/15 text-[#F43F5E] border border-rose-500/30 text-xs font-medium">
                        Expired
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#22D3EE]/15 text-[#22D3EE] border border-[#22D3EE]/30 text-xs font-medium">
                        Available
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-semibold text-[var(--nx-text-primary)]">
                    {q.title}
                  </h3>
                  <p className="text-sm text-[var(--nx-text-secondary)] mt-1.5">
                    {q.description ||
                      'Answer all multiple-choice questions within the time limit.'}
                  </p>

                  <div className="flex flex-wrap gap-4 text-xs text-[var(--nx-text-secondary)] mt-4">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#22D3EE]" /> {q.duration_minutes}{' '}
                      minutes
                    </span>
                    <span>{q.question_count || 0} questions</span>
                    <span>
                      Passing: {q.passing_marks}/{q.max_marks}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-4 mt-4 border-t border-[var(--nx-border)]">
                  <span className="text-xs text-[var(--nx-text-secondary)]">
                    {q.end_time
                      ? `Due ${new Date(q.end_time).toLocaleDateString()}`
                      : 'No deadline'}
                  </span>

                  {completed ? (
                    q.show_results ? (
                      <button
                        type="button"
                        disabled={loadingResults}
                        onClick={() => handleViewResults(q)}
                        className="px-3.5 py-1.5 rounded-xl bg-[#8B5CF6]/15 text-[#A78BFA] hover:bg-[#8B5CF6]/25 border border-[#8B5CF6]/30 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Award className="w-3.5 h-3.5" />
                        View Results
                      </button>
                    ) : (
                      <span className="text-xs text-[var(--nx-text-secondary)]">
                        Results hidden
                      </span>
                    )
                  ) : (
                    !expired && (
                      <button
                        type="button"
                        onClick={() =>
                          router.push(`/student/quizzes/${q.id}/attempt`)
                        }
                        className="px-4 py-1.5 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Play className="w-3.5 h-3.5" />
                        {q.attempt_id ? 'Resume Quiz' : 'Start Quiz'}
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={Boolean(resultModal)}
        onClose={() => setResultModal(null)}
        title={`Quiz Results: ${resultModal?.quiz?.title || ''}`}
        maxWidth="max-w-2xl"
      >
        {resultModal && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#8B5CF6]/10 border border-[#8B5CF6]/30 flex items-center justify-between">
              <div>
                <p className="text-xs text-[#A78BFA] font-semibold uppercase">
                  Your Score
                </p>
                <p className="text-2xl font-bold text-[var(--nx-text-primary)]">
                  {resultModal.attempt?.total_marks} /{' '}
                  {resultModal.quiz?.max_marks}
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  resultModal.attempt?.total_marks >=
                  resultModal.quiz?.passing_marks
                    ? 'bg-[#10B981] text-white'
                    : 'bg-[#F43F5E] text-white'
                }`}
              >
                {resultModal.attempt?.total_marks >=
                resultModal.quiz?.passing_marks
                  ? 'Passed'
                  : 'Needs Improvement'}
              </span>
            </div>

            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {(resultModal.answers || []).map((ans, idx) => (
                <div
                  key={ans.id || idx}
                  className="p-4 rounded-xl bg-[var(--nx-elevated)] border border-[var(--nx-border)] space-y-2 text-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-[var(--nx-text-primary)]">
                      {idx + 1}. {ans.question_text}
                    </p>
                    {ans.is_correct ? (
                      <CheckCircle2 className="w-5 h-5 text-[#10B981] shrink-0" />
                    ) : (
                      <XCircle className="w-5 h-5 text-[#F43F5E] shrink-0" />
                    )}
                  </div>
                  <div className="text-xs space-y-1">
                    <p className="text-[var(--nx-text-secondary)]">
                      Your answer:{' '}
                      <strong
                        className={
                          ans.is_correct ? 'text-[#10B981]' : 'text-[#F43F5E]'
                        }
                      >
                        {ans.selected_answer || 'Not answered'}
                      </strong>
                    </p>
                    {!ans.is_correct && (
                      <p className="text-[#10B981]">
                        Correct answer: <strong>{ans.correct_answer}</strong>
                      </p>
                    )}
                    {ans.explanation && (
                      <p className="text-[var(--nx-text-secondary)] bg-[var(--nx-card)] border border-[var(--nx-border)] p-2 rounded-lg mt-1">
                        {ans.explanation}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
