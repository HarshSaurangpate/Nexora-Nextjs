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
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Question Bank
        </button>

        {onRetakeNew && (
          <button
            type="button"
            onClick={onRetakeNew}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            Take Another Quiz
          </button>
        )}
      </div>

      {/* Summary Banner */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Award className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                Quiz Results
              </h1>
              <p className="text-xs sm:text-sm text-slate-500">
                {attempt.course_code ? `${attempt.course_code} — ` : ''}
                {attempt.course_title || 'Course Quiz'} •{' '}
                <span className="capitalize">{attempt.quiz_mode}</span> Mode
              </p>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-2xl sm:text-3xl font-bold text-indigo-600">
              Score: {attempt.score}/{attempt.total_questions}
            </p>
            <p className="text-sm font-semibold text-slate-700">
              Percentage: {pct.toFixed(pct % 1 === 0 ? 0 : 1)}%
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/60">
            <p className="text-xs text-slate-500">Total Questions</p>
            <p className="text-lg font-bold text-slate-900 mt-0.5">
              {attempt.total_questions}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200/60">
            <p className="text-xs text-emerald-700">Correct Answers</p>
            <p className="text-lg font-bold text-emerald-800 mt-0.5">
              {attempt.correct_answers}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200/60">
            <p className="text-xs text-red-700">Incorrect Answers</p>
            <p className="text-lg font-bold text-red-800 mt-0.5">
              {attempt.incorrect_answers}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200/60 flex items-center justify-between">
            <div>
              <p className="text-xs text-amber-800">Unattempted / Time</p>
              <p className="text-sm font-bold text-amber-900 mt-0.5">
                {attempt.unanswered_questions} skipped •{' '}
                <span className="inline-flex items-center gap-0.5">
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
        <h2 className="text-lg font-bold text-slate-900">
          Detailed Answer Review &amp; Explanations
        </h2>

        {reviews.map((item, idx) => {
          const isCorrect = Boolean(item.is_correct);
          const isUnanswered = !item.selected_option;

          return (
            <div
              key={item.id}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Question {idx + 1}
                  {item.topic ? ` • ${item.topic}` : ''}
                </span>
                {isUnanswered ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
                    <MinusCircle className="w-3.5 h-3.5" /> Unattempted
                  </span>
                ) : isCorrect ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Correct
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 text-xs font-semibold">
                    <XCircle className="w-3.5 h-3.5" /> Incorrect
                  </span>
                )}
              </div>

              <p className="text-sm sm:text-base font-semibold text-slate-900">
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
                    'bg-slate-50 border-slate-200 text-slate-700';
                  if (isRight) {
                    badgeStyle =
                      'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold';
                  } else if (isPicked && !isRight) {
                    badgeStyle =
                      'bg-red-50 border-red-300 text-red-900 font-semibold';
                  }

                  return (
                    <div
                      key={letter}
                      className={`px-3 py-2 rounded-xl border ${badgeStyle}`}
                    >
                      <strong>{letter}.</strong> {item[key]}
                      {isRight && (
                        <span className="ml-2 text-[11px] font-bold text-emerald-700">
                          (Correct Answer)
                        </span>
                      )}
                      {isPicked && !isRight && (
                        <span className="ml-2 text-[11px] font-bold text-red-700">
                          (Your Answer)
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-100 text-xs sm:text-sm text-slate-700 flex items-start gap-2">
                <Lightbulb className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-slate-900">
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
