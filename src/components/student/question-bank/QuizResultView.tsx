'use client';

import React from 'react';
import {
  CheckCircle2,
  XCircle,
  MinusCircle,
  Clock,
  Award,
  Lightbulb,
  ArrowLeft,
  RotateCcw,
} from 'lucide-react';
import { QbQuizAnswerReviewItem, QbQuizAttemptSummary } from '@/types';

interface QuizResultViewProps {
  attempt: QbQuizAttemptSummary;
  reviews: QbQuizAnswerReviewItem[];
  onBackToBank: () => void;
  onRetakeNew?: () => void;
}

export default function QuizResultView({
  attempt,
  reviews,
  onBackToBank,
  onRetakeNew,
}: QuizResultViewProps) {
  const formatDuration = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return mins > 0 ? `${mins}m ${rem}s` : `${rem}s`;
  };

  const pct = Number(attempt.percentage || 0);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToBank}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--nx-text-secondary)] hover:text-[var(--nx-accent-text)] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Question Bank
        </button>

        {onRetakeNew && (
          <button
            type="button"
            onClick={onRetakeNew}
            className="nx-btn nx-btn-primary px-4 py-2 text-xs sm:text-sm"
          >
            <RotateCcw className="w-4 h-4" />
            Take Another Quiz
          </button>
        )}
      </div>

      {/* Summary Banner */}
      <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)] border border-[var(--nx-pill-border)] flex items-center justify-center shrink-0">
              <Award className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[var(--nx-text-primary)]">
                Quiz Results
              </h1>
              <p className="text-xs sm:text-sm text-[var(--nx-text-secondary)]">
                {attempt.course_code ? `${attempt.course_code} — ` : ''}
                {attempt.course_title || 'Course Quiz'} •{' '}
                <span className="capitalize">{attempt.quiz_mode}</span> Mode
              </p>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-2xl sm:text-3xl font-bold text-[var(--nx-accent-text)]">
              Score: {attempt.score}/{attempt.total_questions}
            </p>
            <p className="text-sm font-semibold text-[var(--nx-text-primary)]">
              Percentage: {pct.toFixed(pct % 1 === 0 ? 0 : 1)}%
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[var(--nx-border)]">
          <div className="p-3.5 rounded-xl bg-[var(--nx-elevated)] border border-[var(--nx-border)]">
            <p className="text-xs text-[var(--nx-text-secondary)]">Total Questions</p>
            <p className="text-lg font-bold text-[var(--nx-text-primary)] mt-0.5">
              {attempt.total_questions}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30">
            <p className="text-xs text-[#10B981]">Correct Answers</p>
            <p className="text-lg font-bold text-[#10B981] mt-0.5">
              {attempt.correct_answers}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30">
            <p className="text-xs text-[#F43F5E]">Incorrect Answers</p>
            <p className="text-lg font-bold text-[#F43F5E] mt-0.5">
              {attempt.incorrect_answers}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-between">
            <div>
              <p className="text-xs text-[#F59E0B]">Unattempted / Time</p>
              <p className="text-sm font-bold text-[var(--nx-text-primary)] mt-0.5">
                {attempt.unanswered_questions} skipped •{' '}
                <span className="inline-flex items-center gap-0.5 text-[#F59E0B]">
                  <Clock className="w-3.5 h-3.5" />
                  {formatDuration(attempt.time_taken || 0)}
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Detailed Answer Review */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-[var(--nx-text-primary)]">
          Detailed Answer Review &amp; Explanations
        </h2>

        {reviews.map((item, idx) => {
          const isCorrect = Boolean(item.is_correct);
          const isUnanswered = !item.selected_option;

          return (
            <div
              key={item.id}
              className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--nx-text-secondary)]">
                  Question {idx + 1}
                  {item.topic ? ` • ${item.topic}` : ''}
                </span>
                {isUnanswered ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[var(--nx-text-secondary)] text-xs font-semibold">
                    <MinusCircle className="w-3.5 h-3.5" /> Unattempted
                  </span>
                ) : isCorrect ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[#10B981] text-xs font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Correct
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-[#F43F5E] text-xs font-semibold">
                    <XCircle className="w-3.5 h-3.5" /> Incorrect
                  </span>
                )}
              </div>

              <p className="text-sm sm:text-base font-semibold text-[var(--nx-text-primary)]">
                {item.question_text}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm">
                {(['A', 'B', 'C', 'D'] as const).map((letter) => {
                  const key = `option_${letter.toLowerCase()}` as
                    | 'option_a'
                    | 'option_b'
                    | 'option_c'
                    | 'option_d';
                  const isRight = item.correct_option === letter;
                  const isPicked = item.selected_option === letter;

                  let badgeStyle =
                    'bg-[var(--nx-elevated)] border-[var(--nx-border)] text-[var(--nx-text-secondary)]';
                  if (isRight) {
                    badgeStyle =
                      'bg-emerald-500/15 border-emerald-500/40 text-[#10B981] font-semibold';
                  } else if (isPicked && !isRight) {
                    badgeStyle =
                      'bg-rose-500/15 border-rose-500/40 text-[#F43F5E] font-semibold';
                  }

                  return (
                    <div
                      key={letter}
                      className={`px-3 py-2 rounded-xl border ${badgeStyle}`}
                    >
                      <strong className="text-[var(--nx-text-primary)]">{letter}.</strong> {item[key]}
                      {isRight && (
                        <span className="ml-2 text-[11px] font-bold text-[#10B981]">
                          (Correct Answer)
                        </span>
                      )}
                      {isPicked && !isRight && (
                        <span className="ml-2 text-[11px] font-bold text-[#F43F5E]">
                          (Your Answer)
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="p-3.5 rounded-xl bg-[var(--nx-pill-bg)] border border-[var(--nx-pill-border)] text-xs sm:text-sm text-[var(--nx-text-secondary)] flex items-start gap-2">
                <Lightbulb className="w-4 h-4 text-[var(--nx-accent-text)] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[var(--nx-text-primary)]">
                    Explanation:{' '}
                  </span>
                  {item.explanation}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
