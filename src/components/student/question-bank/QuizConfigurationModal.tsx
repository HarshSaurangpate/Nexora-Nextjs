'use client';

import React, { useState } from 'react';
import { BookOpen, Zap, Shuffle, Play } from 'lucide-react';
import Modal from '@/components/common/Modal';
import { QbQuizMode, QuestionSetItem } from '@/types';

interface QuizConfigurationModalProps {
  isOpen: boolean;
  onClose: () => void;
  courseTitle: string;
  selectedSubjectTitle?: string | null;
  totalQuestions: number;
  topics: string[];
  questionSets: QuestionSetItem[];
  starting: boolean;
  onStartQuiz: (config: {
    mode: QbQuizMode;
    questionCount: number;
    questionSetId?: number;
    topic?: string;
    instantFeedback: boolean;
  }) => void;
}

export default function QuizConfigurationModal({
  isOpen,
  onClose,
  courseTitle,
  selectedSubjectTitle,
  totalQuestions,
  topics,
  questionSets,
  starting,
  onStartQuiz,
}: QuizConfigurationModalProps) {
  const [mode, setMode] = useState<QbQuizMode>('practice');
  const [practiceCount, setPracticeCount] = useState(
    Math.min(10, Math.max(1, totalQuestions))
  );
  const [randomCount, setRandomCount] = useState(5);
  const [selectedSetId, setSelectedSetId] = useState<string>(
    questionSets[0] ? String(questionSets[0].id) : ''
  );
  const [topic, setTopic] = useState('');
  const [instantFeedback, setInstantFeedback] = useState(false);

  const effectiveSetId = selectedSetId || (questionSets[0] ? String(questionSets[0].id) : '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onStartQuiz({
      mode,
      questionCount:
        mode === 'quick'
          ? 4
          : mode === 'random'
          ? Math.min(randomCount, totalQuestions)
          : Math.min(practiceCount, totalQuestions),
      questionSetId:
        mode === 'quick' && effectiveSetId ? Number(effectiveSetId) : undefined,
      topic: mode === 'practice' && topic ? topic : undefined,
      instantFeedback: mode === 'practice' ? instantFeedback : false,
    });
  };

  const modes: Array<{
    id: QbQuizMode;
    title: string;
    desc: string;
    icon: typeof BookOpen;
  }> = [
    {
      id: 'practice',
      title: 'Practice Quiz',
      desc: 'Select question count & topic with step-by-step navigation.',
      icon: BookOpen,
    },
    {
      id: 'quick',
      title: 'Quick Quiz (4 Qs)',
      desc: 'Attempt a 4-question uploaded set directly.',
      icon: Zap,
    },
    {
      id: 'random',
      title: 'Random Quiz',
      desc: 'Randomized non-duplicate questions from the whole course bank.',
      icon: Shuffle,
    },
  ];

  const randomChoices = [5, 10, 15, 20];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Start Quiz — ${selectedSubjectTitle || courseTitle}`}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {selectedSubjectTitle && (
          <div className="px-3.5 py-2 rounded-xl bg-violet-50 border border-violet-200 text-xs text-violet-900">
            Subject Scope: <strong>{selectedSubjectTitle}</strong>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {modes.map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            const disabled = m.id === 'quick' && questionSets.length === 0;
            return (
              <button
                key={m.id}
                type="button"
                disabled={disabled}
                onClick={() => setMode(m.id)}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  active
                    ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-500/15'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <Icon
                  className={`w-5 h-5 mb-2 ${
                    active ? 'text-indigo-600' : 'text-slate-500'
                  }`}
                />
                <p className="text-sm font-semibold text-slate-900">{m.title}</p>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                  {m.desc}
                </p>
              </button>
            );
          })}
        </div>

        {mode === 'practice' && (
          <div className="space-y-4 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Number of Questions (max {totalQuestions})
                </label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, totalQuestions)}
                  value={practiceCount}
                  onChange={(e) =>
                    setPracticeCount(
                      Math.min(
                        Math.max(1, Number(e.target.value) || 1),
                        Math.max(1, totalQuestions)
                      )
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Filter by Topic (optional)
                </label>
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  <option value="">All Topics</option>
                  {topics.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={instantFeedback}
                onChange={(e) => setInstantFeedback(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-indigo-600"
              />
              <span>
                Allow <strong>Check Answer</strong> feedback during practice
                (correct answer &amp; explanation shown only after locking your
                choice for a question).
              </span>
            </label>
          </div>
        )}

        {mode === 'quick' && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              Choose Uploaded 4-Question Set
            </label>
            <select
              value={effectiveSetId}
              onChange={(e) => setSelectedSetId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm"
            >
              {questionSets.map((qs) => (
                <option key={qs.id} value={qs.id}>
                  {qs.title} ({qs.question_count} Qs — by {qs.uploader_name})
                </option>
              ))}
            </select>
          </div>
        )}

        {mode === 'random' && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
            <label className="block text-xs font-medium text-slate-700">
              Select Random Question Count ({totalQuestions} available)
            </label>
            <div className="grid grid-cols-4 gap-2">
              {randomChoices.map((count) => {
                const exceeds = count > totalQuestions;
                const selected = randomCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    disabled={totalQuestions === 0}
                    onClick={() => setRandomCount(count)}
                    className={`py-2.5 rounded-xl border text-sm font-semibold transition-colors ${
                      selected
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {exceeds && count > totalQuestions
                      ? `${totalQuestions} (max)`
                      : `${count} Qs`}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500">
              If fewer than the selected number exist, all available unique
              questions ({totalQuestions}) will be included without duplicates.
            </p>
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={starting || totalQuestions === 0}
            className="px-5 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <Play className="w-4 h-4" />
            {starting ? 'Starting Quiz...' : 'Start Quiz'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
