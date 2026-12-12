'use client';

import React from 'react';
import { User, Calendar, Activity, Trash2 } from 'lucide-react';
import { QuestionBankItem } from '@/types';

interface QuestionCardProps {
  question: QuestionBankItem;
  currentUserId: number;
  onDelete?: (question: QuestionBankItem) => void;
}

export default function QuestionCard({
  question,
  currentUserId,
  onDelete,
}: QuestionCardProps) {
  const isOwner = question.created_by === currentUserId;
  const options: Array<{ key: 'A' | 'B' | 'C' | 'D'; text: string }> = [
    { key: 'A', text: question.option_a },
    { key: 'B', text: question.option_b },
    { key: 'C', text: question.option_c },
    { key: 'D', text: question.option_d },
  ];

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col justify-between gap-4 hover:shadow-xs transition-shadow">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {question.course_code && (
              <span className="px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold">
                {question.course_code}
              </span>
            )}
            {question.subject_title && (
              <span className="px-2.5 py-0.5 rounded-lg bg-violet-50 text-violet-700 text-xs font-medium">
                {question.subject_title}
              </span>
            )}
            {question.topic && question.topic !== question.subject_title && (
              <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium">
                {question.topic}
              </span>
            )}
            {isOwner && (
              <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                Added by You
              </span>
            )}
          </div>

          {isOwner && onDelete && (
            <button
              type="button"
              onClick={() => onDelete(question)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
              title="Delete your question"
              aria-label="Delete your question"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        <h3 className="text-sm sm:text-base font-semibold text-slate-900 leading-snug">
          {question.question_text}
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {options.map((opt) => (
            <div
              key={opt.key}
              className="px-3 py-2 rounded-xl border border-slate-200/80 bg-slate-50/60 text-xs sm:text-sm text-slate-700 flex items-start gap-2"
            >
              <span className="font-bold text-indigo-600 shrink-0">
                {opt.key}.
              </span>
              <span className="break-words">{opt.text}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1 font-medium text-slate-600">
            <User className="w-3.5 h-3.5 text-slate-400" />
            {question.uploader_name || 'Student'}
          </span>
          <span className="inline-flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            {new Date(question.created_at).toLocaleDateString()}
          </span>
        </div>

        <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
          <Activity className="w-3.5 h-3.5 text-indigo-500" />
          {question.attempt_count ?? 0} quiz attempt
          {(question.attempt_count ?? 0) === 1 ? '' : 's'}
        </span>
      </div>
    </div>
  );
}
