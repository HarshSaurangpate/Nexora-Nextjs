'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'react-toastify';
import {
  Clock,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Send,
} from 'lucide-react';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import { Question, QuestionOption, Quiz, QuizAttempt } from '@/types';
import Loader from '@/components/common/Loader';

interface QuizSubmitResult {
  total_marks: number;
  max_marks: number;
  passing_marks: number;
  passed: boolean;
  show_results: boolean;
}

export default function QuizAttemptPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();

  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<number, QuestionOption>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<QuizSubmitResult | null>(null);

  const answersRef = useRef(answers);
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);
  const submittedRef = useRef(false);

  const handleSubmitQuiz = useCallback(
    async (isAuto = false) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      try {
        const formatted = questions.map((q) => ({
          question_id: q.id,
          selected_answer: answersRef.current[q.id] || null,
        }));
        const res = await apiClient.post<QuizSubmitResult>(
          `/quizzes/${id}/submit`,
          { answers: formatted }
        );
        if (res.success && res.data) {
          setResult(res.data);
          toast.success(
            isAuto ? 'Time expired! Quiz auto-submitted.' : 'Quiz submitted!'
          );
        }
      } catch (err) {
        submittedRef.current = false;
        toast.error(extractErrorMessage(err, 'Failed to submit quiz'));
      } finally {
        setSubmitting(false);
      }
    },
    [id, questions]
  );

  useEffect(() => {
    const start = async () => {
      try {
        const res = await apiClient.post<{
          quiz: Quiz;
          questions: Question[];
          attempt: QuizAttempt;
        }>(`/quizzes/${id}/start`);
        if (res.success && res.data) {
          const { quiz: quizData, questions: qList, attempt } = res.data;
          setQuiz(quizData);
          setQuestions(qList || []);

          const startTimeMs = new Date(attempt.started_at).getTime();
          const endTimeMs =
            startTimeMs + quizData.duration_minutes * 60 * 1000;
          const remaining = Math.max(
            0,
            Math.floor((endTimeMs - Date.now()) / 1000)
          );
          setTimeLeft(remaining);
        }
      } catch (err) {
        toast.error(extractErrorMessage(err, 'Cannot start quiz'));
        router.replace('/student/quizzes');
      } finally {
        setLoading(false);
      }
    };
    start();
  }, [id, router]);

  useEffect(() => {
    if (timeLeft === null || result) return;
    if (timeLeft <= 0) {
      if (questions.length > 0) handleSubmitQuiz(true);
      return;
    }
    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev !== null ? Math.max(0, prev - 1) : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [timeLeft, result, questions.length, handleSubmitQuiz]);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (loading) return <Loader text="Starting quiz..." />;

  if (result) {
    return (
      <div className="max-w-lg mx-auto bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-8 text-center space-y-4">
        <div
          className={`w-14 h-14 mx-auto rounded-2xl flex items-center justify-center ${
            result.passed
              ? 'bg-emerald-500/15 text-[#10B981]'
              : 'bg-amber-500/15 text-[#F59E0B]'
          }`}
        >
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">
          Quiz Submitted!
        </h1>
        <p className="text-sm text-[var(--nx-text-secondary)]">{quiz?.title}</p>

        <div className="bg-[var(--nx-elevated)] rounded-xl p-5 border border-[var(--nx-border)]">
          <p className="text-xs uppercase font-semibold text-[var(--nx-text-secondary)]">
            Your Score
          </p>
          <p className="text-3xl font-bold text-[#A78BFA] mt-1">
            {result.total_marks} / {result.max_marks}
          </p>
          <p className="text-xs text-[var(--nx-text-secondary)] mt-1">
            Passing Marks: {result.passing_marks} •{' '}
            <strong
              className={result.passed ? 'text-[#10B981]' : 'text-[#F43F5E]'}
            >
              {result.passed ? 'Passed' : 'Did not pass'}
            </strong>
          </p>
        </div>

        <Link
          href="/student/quizzes"
          className="inline-block px-5 py-2.5 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl transition-colors"
        >
          Back to Quizzes
        </Link>
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="text-center py-12 bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)]">
        <p className="text-[var(--nx-text-secondary)]">
          This quiz has no questions yet.
        </p>
        <Link
          href="/student/quizzes"
          className="text-[#22D3EE] text-sm font-medium mt-2 inline-block hover:underline"
        >
          Back to Quizzes
        </Link>
      </div>
    );
  }

  const currentQ = questions[currentIndex];
  const answeredCount = Object.keys(answers).length;

  return (
    <div className="max-w-4xl mx-auto space-y-4 sm:space-y-6">
      <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-bold text-[var(--nx-text-primary)] break-words">
            {quiz?.title}
          </h1>
          <p className="text-xs text-[var(--nx-text-secondary)]">
            Question {currentIndex + 1} of {questions.length} • {answeredCount}{' '}
            answered
          </p>
        </div>
        <div
          className={`px-3.5 py-2 rounded-xl font-mono text-sm font-bold inline-flex items-center gap-2 shrink-0 ${
            timeLeft !== null && timeLeft < 60
              ? 'bg-rose-500/15 text-[#F43F5E] border border-rose-500/30'
              : 'bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30'
          }`}
        >
          <Clock className="w-4 h-4" />
          {timeLeft !== null ? formatTime(timeLeft) : '--:--'}
        </div>
      </div>

      {/* Compact Mobile Question Map */}
      <div className="lg:hidden bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-3 space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold text-[var(--nx-text-secondary)]">
          <span>Question Navigator</span>
          <span>
            {answeredCount}/{questions.length} answered
          </span>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {questions.map((q, idx) => {
            const isAnswered = Boolean(answers[q.id]);
            const isCurrent = idx === currentIndex;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setCurrentIndex(idx)}
                className={`min-w-9 h-9 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                  isCurrent
                    ? 'bg-[#8B5CF6] text-white'
                    : isAnswered
                      ? 'bg-emerald-500/20 text-[#10B981] border border-emerald-500/30'
                      : 'bg-[var(--nx-elevated)] text-[var(--nx-text-secondary)]'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5 sm:gap-6">
        <div className="lg:col-span-3 bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-4 sm:p-6 flex flex-col justify-between min-h-[300px] sm:min-h-[340px]">
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="px-2.5 py-0.5 rounded-lg bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[var(--nx-text-secondary)] text-xs font-semibold">
                Question {currentIndex + 1} ({currentQ.marks || 1} pt)
              </span>
              {currentQ.topic && (
                <span className="text-xs text-[#22D3EE]">{currentQ.topic}</span>
              )}
            </div>

            <h2 className="text-base sm:text-lg font-semibold text-[var(--nx-text-primary)] mb-5">
              {currentQ.question_text}
            </h2>

            <div className="space-y-3">
              {(['A', 'B', 'C', 'D'] as const).map((opt) => {
                const key = `option_${opt.toLowerCase()}` as
                  | 'option_a'
                  | 'option_b'
                  | 'option_c'
                  | 'option_d';
                const text = currentQ[key];
                if (!text) return null;
                const selected = answers[currentQ.id] === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() =>
                      setAnswers({ ...answers, [currentQ.id]: opt })
                    }
                    className={`w-full text-left p-4 rounded-xl border text-sm transition-colors flex items-center gap-3 ${
                      selected
                        ? 'border-[#8B5CF6] bg-[#8B5CF6]/15 text-[var(--nx-text-primary)] font-medium'
                        : 'border-[var(--nx-border)] bg-[var(--nx-elevated)] hover:border-[#8B5CF6]/40 text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                        selected
                          ? 'bg-[#8B5CF6] text-white'
                          : 'bg-[var(--nx-card)] border border-[var(--nx-border)] text-[var(--nx-text-secondary)]'
                      }`}
                    >
                      {opt}
                    </span>
                    <span>{text}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-6 mt-6 border-t border-[var(--nx-border)]">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((i) => i - 1)}
              className="px-4 min-h-11 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-elevated)] text-sm font-medium text-[var(--nx-text-primary)] hover:border-[#8B5CF6]/40 disabled:opacity-40 inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" /> Previous
            </button>

            {currentIndex < questions.length - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIndex((i) => i + 1)}
                className="px-5 min-h-11 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold inline-flex items-center gap-1 transition-colors"
              >
                Next <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmitQuiz(false)}
                className="px-5 min-h-11 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Submitting...' : 'Submit Quiz'}
              </button>
            )}
          </div>
        </div>

        <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5 h-fit space-y-4">
          <h3 className="text-sm font-semibold text-[var(--nx-text-primary)]">
            Questions
          </h3>
          <div className="grid grid-cols-5 gap-2">
            {questions.map((q, idx) => {
              const isAnswered = Boolean(answers[q.id]);
              const isCurrent = idx === currentIndex;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
                    isCurrent
                      ? 'bg-[#8B5CF6] text-white'
                      : isAnswered
                        ? 'bg-emerald-500/20 text-[#10B981] border border-emerald-500/30'
                        : 'bg-[var(--nx-elevated)] text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSubmitQuiz(false)}
            className="w-full py-2.5 bg-[#10B981] hover:bg-emerald-600 text-white text-xs font-semibold rounded-xl disabled:opacity-60 transition-colors"
          >
            Finish & Submit
          </button>
        </div>
      </div>
    </div>
  );
}
