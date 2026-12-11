'use client';

import React from 'react';
import {
  HelpCircle,
  Users,
  ClipboardList,
  Sparkles,
} from 'lucide-react';
import { QuestionBankStats as StatsType } from '@/types';

export default function QuestionBankStats({
  stats,
}: {
  stats: StatsType;
}) {
  const cards = [
    {
      label: 'Total Questions',
      value: stats.total_questions,
      icon: HelpCircle,
      color: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: 'Total Contributors',
      value: stats.total_contributors,
      icon: Users,
      color: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Total Quizzes Available',
      value: stats.total_quizzes_available,
      icon: ClipboardList,
      color: 'bg-blue-50 text-blue-600',
    },
    {
      label: 'Questions Added by Me',
      value: stats.my_questions,
      icon: Sparkles,
      color: 'bg-amber-50 text-amber-600',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="bg-white rounded-2xl border border-slate-200/80 p-5 flex items-center justify-between gap-3"
          >
            <div>
              <p className="text-xs font-medium text-slate-500">{card.label}</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {card.value}
              </p>
            </div>
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.color}`}
            >
              <Icon className="w-5 h-5" />
            </div>
          </div>
        );
      })}
    </div>
  );
}
