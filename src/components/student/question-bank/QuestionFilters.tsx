'use client';

import React from 'react';
import { Tag } from 'lucide-react';

export type QuestionFilterTab = 'all' | 'my' | 'others';

interface QuestionFiltersProps {
  filterTab: QuestionFilterTab;
  onFilterTabChange: (tab: QuestionFilterTab) => void;
  topics: string[];
  selectedTopic: string;
  onTopicChange: (topic: string) => void;
  totalMatching: number;
}

export default function QuestionFilters({
  filterTab,
  onFilterTabChange,
  topics,
  selectedTopic,
  onTopicChange,
  totalMatching,
}: QuestionFiltersProps) {
  const tabs: Array<{ id: QuestionFilterTab; label: string }> = [
    { id: 'all', label: 'All Questions' },
    { id: 'my', label: 'My Questions' },
    { id: 'others', label: "Other Students' Questions" },
  ];

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="inline-flex flex-wrap bg-[var(--nx-card)] p-1 rounded-xl border border-[var(--nx-border)] self-start">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onFilterTabChange(tab.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
              filterTab === tab.id
                ? 'bg-[#506375] text-white'
                : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {topics.length > 0 && (
          <div className="flex items-center gap-1.5 bg-[var(--nx-card)] px-3 py-1.5 rounded-xl border border-[var(--nx-border)]">
            <Tag className="w-3.5 h-3.5 text-[var(--nx-accent-text)]" />
            <select
              value={selectedTopic}
              onChange={(e) => onTopicChange(e.target.value)}
              aria-label="Filter by topic"
              className="text-xs sm:text-sm text-[var(--nx-text-primary)] bg-transparent focus:outline-none"
            >
              <option value="">All Topics</option>
              {topics.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        )}

        <span className="text-xs font-medium text-[var(--nx-text-secondary)]">
          {totalMatching} question{totalMatching === 1 ? '' : 's'}
        </span>
      </div>
    </div>
  );
}
