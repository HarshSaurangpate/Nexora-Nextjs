'use client';

import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import {
  Clock,
  ChevronLeft,
  ChevronRight,
  Send,
  CheckCircle2,
  XCircle,
  Lightbulb,
} from 'lucide-react';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import {
  QbQuizAnswerReviewItem,
  QbQuizAttemptSummary,
  QbQuizQuestionItem,
  QuestionOption,
} from '@/types';
import ConfirmDialog from '@/components/common/ConfirmDialog';

interface PracticeCheckFeedback {
  question_id: number;
  selected_option: QuestionOption;
  correct_option: QuestionOption;
  is_correct: boolean;
  explanation: string;
}

interface QuizAttemptViewProps {
  courseTitle: string;
  attempt: QbQuizAttemptSummary;
  questions: QbQuizQuestionItem[];
  instantFeedback: boolean;
  onCancelExit: () => void;
  onSubmitted: (result: {
    attempt: QbQuizAttemptSummary;
    reviews: QbQuizAnswerReviewItem[];
  }) => void;
}

export default function QuizAttemptView({
  courseTitle,
  attempt,
  questions,
  instantFeedback,
  onCancelExit,
  onSubmitted,
}: QuizAttemptViewProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, QuestionOption>>({});
  const [practiceFeedback, setPracticeFeedback] = useState<
    Record<number, PracticeCheckFeedback>
  >({});
  const [checkingId, setCheckingId] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const currentQ = questions[currentIndex];
  const answeredCount = Object.keys(answers).length;
  const currentFeedback = currentQ ? practiceFeedback[currentQ.id] : undefined;

  const handleSelectOption = (questionId: number, opt: QuestionOption) => {
    if (practiceFeedback[questionId]) return;
    setAnswers((prev) => ({ ...prev, [questionId]: opt }));
  };

  const handleCheckPracticeAnswer = async () => {
    if (!currentQ) return;
    const chosen = answers[currentQ.id];
    if (!chosen) {
      toast.info('Select an option first to check your answer');
      return;
    }
    setCheckingId(currentQ.id);
    try {
      const res = await apiClient.post<PracticeCheckFeedback>(
        `/question-bank/quizzes/${attempt.id}/check-answer`,
        {
          questionId: currentQ.id,
          selectedOption: chosen,
        }
      );
      if (res.success && res.data) {
        setPracticeFeedback((prev) => ({ ...prev, [currentQ.id]: res.data! }));
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to check answer'));
    } finally {
      setCheckingId(null);
    }
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const formatted = questions.map((q) => ({
        questionId: q.id,
        selectedOption: answers[q.id] ?? null,
      }));
      const res = await apiClient.post<{
        attempt: QbQuizAttemptSummary;
        reviews: QbQuizAnswerReviewItem[];
      }>(`/question-bank/quizzes/${attempt.id}/submit`, {
        answers: formatted,
        timeTaken: elapsedSeconds,
      });
      if (res.success && res.data) {
        toast.success('Quiz submitted successfully!');
        setConfirmSubmit(false);
        onSubmitted(res.data);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to submit quiz'));
    } finally {
      setSubmitting(false);
    }
  };

  if (!currentQ) return null;

  const modeLabel =
    attempt.quiz_mode === 'quick'
      ? 'Quick Quiz'
      : attempt.quiz_mode === 'random'
      ? 'Random Quiz'
      : 'Practice Quiz';

  const options: Array<{ key: QuestionOption; label: string }> = [
    { key: 'A', label: currentQ.option_a },
    { key: 'B', label: currentQ.option_b },
    { key: 'C', label: currentQ.option_c },
    { key: 'D', label: currentQ.option_d },
  ];

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold">
            {modeLabel}
          </span>
          <h1 className="text-lg font-bold text-slate-900 mt-1">
            {courseTitle}
          </h1>
          <p className="text-xs text-slate-500">
            Answered {answeredCount} of {questions.length} questions
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-mono font-semibold">
            <Clock className="w-4 h-4 text-indigo-600" />
            {formatTime(elapsedSeconds)}
          </div>
          <button
            type="button"
            onClick={onCancelExit}
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Exit
          </button>
        </div>
      </div>

      {/* Question Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-indigo-600 uppercase tracking-wider">
            Question {currentIndex + 1} of {questions.length}
          </span>
          {currentQ.topic && (
            <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-medium">
              {currentQ.topic}
            </span>
          )}
        </div>

        <h2 className="text-base sm:text-lg font-semibold text-slate-900 leading-relaxed">
          {currentQ.question_text}
        </h2>

        <div className="space-y-2.5">
          {options.map((opt) => {
            const isSelected = answers[currentQ.id] === opt.key;
            const isCorrectOpt =
              currentFeedback && currentFeedback.correct_option === opt.key;
            const isWrongChosen =
              currentFeedback && isSelected && !currentFeedback.is_correct;

            let styleClass =
              'border-slate-200 bg-white text-slate-700 hover:bg-slate-50';
            if (currentFeedback) {
              if (isCorrectOpt) {
                styleClass =
                  'border-emerald-500 bg-emerald-50 text-emerald-900 font-medium';
              } else if (isWrongChosen) {
                styleClass =
                  'border-red-400 bg-red-50 text-red-900 font-medium';
              }
            } else if (isSelected) {
              styleClass =
                'border-indigo-600 bg-indigo-50/70 text-indigo-900 font-medium';
            }

            return (
              <button
                key={opt.key}
                type="button"
                disabled={Boolean(currentFeedback)}
                onClick={() => handleSelectOption(currentQ.id, opt.key)}
                className={`w-full text-left px-4 py-3 rounded-xl border text-sm flex items-center gap-3 transition-colors ${styleClass}`}
              >
                <span
                  className={`w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${
                    isSelected
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {opt.key}
                </span>
                <span className="flex-1 break-words">{opt.label}</span>
              </button>
            );
          })}
        </div>

        {attempt.quiz_mode === 'practice' &&
          instantFeedback &&
          !currentFeedback && (
            <div className="pt-1">
              <button
                type="button"
                disabled={!answers[currentQ.id] || checkingId === currentQ.id}
                onClick={handleCheckPracticeAnswer}
                className="px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold disabled:opacity-50"
              >
                {checkingId === currentQ.id
                  ? 'Checking...'
                  : 'Check Answer (Immediate Feedback)'}
              </button>
            </div>
          )}

        {currentFeedback && (
          <div
            className={`p-4 rounded-xl border text-xs sm:text-sm space-y-1.5 ${
              currentFeedback.is_correct
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <p className="font-semibold flex items-center gap-1.5">
              {currentFeedback.is_correct ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Correct! Answer is {currentFeedback.correct_option}.
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4 text-red-600" />
                  Incorrect. Correct answer is {currentFeedback.correct_option}.
                </>
              )}
            </p>
            <p className="flex items-start gap-1.5 leading-relaxed">
              <Lightbulb className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{currentFeedback.explanation}</span>
            </p>
          </div>
        )}
      </div>

      {/* Navigation & Question Pills */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {questions.map((q, idx) => {
            const isCurrent = idx === currentIndex;
            const isAnswered = Boolean(answers[q.id]);
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setCurrentIndex(idx)}
                className={`w-8 h-8 rounded-lg text-xs font-semibold transition-colors ${
                  isCurrent
                    ? 'bg-indigo-600 text-white'
                    : isAnswered
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </button>

          {currentIndex < questions.length - 1 ? (
            <button
              type="button"
              onClick={() =>
                setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))
              }
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmSubmit(true)}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <Send className="w-4 h-4" />
              Submit Quiz
            </button>
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmSubmit}
        onClose={() => setConfirmSubmit(false)}
        onConfirm={handleSubmit}
        loading={submitting}
        title="Submit Quiz"
        message={`You have answered ${answeredCount} out of ${questions.length} questions. Ready to submit and view your score and explanations?`}
        confirmText="Submit Quiz"
        confirmVariant="primary"
      />
    </div>
  );
}
