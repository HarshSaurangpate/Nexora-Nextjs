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
          <div className="px-3.5 py-2 rounded-xl bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 text-xs text-[#A78BFA]">
            Subject Scope: <strong className="text-[var(--nx-text-primary)]">{selectedSubjectTitle}</strong>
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
                    ? 'border-[#8B5CF6] bg-[#8B5CF6]/15 ring-2 ring-[#8B5CF6]/20'
                    : 'border-[var(--nx-border)] hover:border-[#8B5CF6]/40 bg-[var(--nx-elevated)]'
                } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <Icon
                  className={`w-5 h-5 mb-2 ${
                    active ? 'text-[#A78BFA]' : 'text-[var(--nx-text-secondary)]'
                  }`}
                />
                <p className="text-sm font-semibold text-[var(--nx-text-primary)]">{m.title}</p>
                <p className="text-[11px] text-[var(--nx-text-secondary)] mt-0.5 leading-snug">
                  {m.desc}
                </p>
              </button>
            );
          })}
        </div>

        {mode === 'practice' && (
          <div className="space-y-4 p-4 rounded-xl bg-[var(--nx-elevated)] border border-[var(--nx-border)]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--nx-text-secondary)] mb-1">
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
                  className="nx-input w-full px-3 py-2 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--nx-text-secondary)] mb-1">
                  Filter by Topic (optional)
                </label>
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="nx-input w-full px-3 py-2 rounded-lg text-sm"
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

            <label className="flex items-start gap-2.5 text-xs text-[var(--nx-text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={instantFeedback}
                onChange={(e) => setInstantFeedback(e.target.checked)}
                className="mt-0.5 rounded border-[var(--nx-border)] text-[#8B5CF6]"
              />
              <span>
                Allow <strong className="text-[var(--nx-text-primary)]">Check Answer</strong> feedback during practice
                (correct answer &amp; explanation shown only after locking your
                choice for a question).
              </span>
            </label>
          </div>
        )}

        {mode === 'quick' && (
          <div className="p-4 rounded-xl bg-[var(--nx-elevated)] border border-[var(--nx-border)] space-y-2">
            <label className="block text-xs font-medium text-[var(--nx-text-secondary)]">
              Choose Uploaded 4-Question Set
            </label>
            <select
              value={effectiveSetId}
              onChange={(e) => setSelectedSetId(e.target.value)}
              className="nx-input w-full px-3 py-2.5 rounded-lg text-sm"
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
          <div className="p-4 rounded-xl bg-[var(--nx-elevated)] border border-[var(--nx-border)] space-y-2.5">
            <label className="block text-xs font-medium text-[var(--nx-text-secondary)]">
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
                        ? 'bg-[#8B5CF6] text-white border-[#8B5CF6]'
                        : 'bg-[var(--nx-card)] text-[var(--nx-text-primary)] border-[var(--nx-border)] hover:border-[#8B5CF6]/40'
                    }`}
                  >
                    {exceeds && count > totalQuestions
                      ? `${totalQuestions} (max)`
                      : `${count} Qs`}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[var(--nx-text-secondary)]">
              If fewer than the selected number exist, all available unique
              questions ({totalQuestions}) will be included without duplicates.
            </p>
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[var(--nx-text-primary)] bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl hover:border-[#8B5CF6]/40 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={starting || totalQuestions === 0}
            className="px-5 py-2 text-sm font-semibold text-white bg-[#10B981] hover:bg-emerald-600 rounded-xl inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors"
          >
            <Play className="w-4 h-4" />
            {starting ? 'Starting Quiz...' : 'Start Quiz'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
