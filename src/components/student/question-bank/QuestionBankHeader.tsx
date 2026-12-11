'use client';

import React from 'react';
import {
  HelpCircle,
  Search,
  Upload,
  PlayCircle,
  History,
} from 'lucide-react';
import { Course } from '@/types';

interface QuestionBankHeaderProps {
  courses: Course[];
  selectedCourseId: string;
  onCourseChange: (courseId: string) => void;
  search: string;
  onSearchChange: (value: string) => void;
  onOpenUpload: () => void;
  onOpenQuizConfig: () => void;
  onToggleHistory: () => void;
  showHistory: boolean;
  hasQuestions: boolean;
}

export default function QuestionBankHeader({
  courses,
  selectedCourseId,
  onCourseChange,
  search,
  onSearchChange,
  onOpenUpload,
  onOpenQuizConfig,
  onToggleHistory,
  showHistory,
  hasQuestions,
}: QuestionBankHeaderProps) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <HelpCircle className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Question Bank</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Collaborate with classmates by uploading 4-question MCQ sets and
              practicing auto-generated quizzes.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleHistory}
            className={`px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${
              showHistory
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <History className="w-4 h-4" />
            {showHistory ? 'Browse Questions' : 'My Quiz Attempts'}
          </button>

          <button
            type="button"
            onClick={onOpenQuizConfig}
            disabled={!hasQuestions}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
          >
            <PlayCircle className="w-4 h-4" />
            Take Quiz
          </button>

          <button
            type="button"
            onClick={onOpenUpload}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Upload className="w-4 h-4" />
            Insert Questions
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-slate-100">
        <div className="md:col-span-5">
          <label className="sr-only" htmlFor="qb-course-select">
            Select Enrolled Course
          </label>
          <select
            id="qb-course-select"
            value={selectedCourseId}
            onChange={(e) => onCourseChange(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.course_code} — {c.title}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-7 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search questions, options, or topics..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>
      </div>
    </div>
  );
}
