'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  Users,
  Search,
  Info,
  ShieldAlert,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { UserRole } from '@/types';

export type ChatConnectionStatus =
  | 'connecting'
  | 'live'
  | 'reconnecting'
  | 'offline';

interface ChatHeaderProps {
  courseCode: string;
  courseTitle: string;
  memberCount: number;
  onlineCount: number;
  connectionStatus: ChatConnectionStatus;
  role: UserRole;
  pendingReportsCount?: number;
  onBackMobile: () => void;
  onSearchMessages: (query: string) => void;
  searchActive: boolean;
  onToggleSearch: () => void;
  onToggleInfo: () => void;
  onOpenModeration?: () => void;
}

export default function ChatHeader({
  courseCode,
  courseTitle,
  memberCount,
  onlineCount,
  connectionStatus,
  role,
  pendingReportsCount = 0,
  onBackMobile,
  onSearchMessages,
  searchActive,
  onToggleSearch,
  onToggleInfo,
  onOpenModeration,
}: ChatHeaderProps) {
  const [query, setQuery] = useState('');

  const statusConfig: Record<
    ChatConnectionStatus,
    { label: string; badgeClass: string; online: boolean }
  > = {
    live: {
      label: 'Live',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      online: true,
    },
    connecting: {
      label: 'Connecting...',
      badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
      online: true,
    },
    reconnecting: {
      label: 'Reconnecting...',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      online: true,
    },
    offline: {
      label: 'Offline',
      badgeClass: 'bg-red-50 text-red-700 border-red-200',
      online: false,
    },
  };

  const st = statusConfig[connectionStatus];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchMessages(query);
  };

  return (
    <div className="bg-white border-b border-slate-200 px-4 py-3 space-y-2.5 shrink-0">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBackMobile}
            className="lg:hidden min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 shrink-0"
            aria-label="Back to course list"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-xs font-bold shrink-0">
                {courseCode}
              </span>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {courseTitle}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-0.5">
              <span className="inline-flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-slate-400" />
                {memberCount} member{memberCount === 1 ? '' : 's'}
              </span>
              {onlineCount > 0 && (
                <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  {onlineCount} active
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium ${st.badgeClass}`}
              >
                {st.online ? (
                  <Wifi className="w-3 h-3" />
                ) : (
                  <WifiOff className="w-3 h-3" />
                )}
                {st.label}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {role === 'teacher' && onOpenModeration && (
            <button
              type="button"
              onClick={onOpenModeration}
              className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Moderation</span>
              {pendingReportsCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-600 text-white text-[10px] font-bold">
                  {pendingReportsCount}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (searchActive) {
                setQuery('');
                onSearchMessages('');
              }
              onToggleSearch();
            }}
            className={`min-h-10 min-w-10 inline-flex items-center justify-center rounded-xl border text-slate-600 transition-colors ${
              searchActive
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                : 'border-slate-200 hover:bg-slate-50'
            }`}
            title="Search messages"
            aria-label="Search messages"
          >
            {searchActive ? (
              <X className="w-4 h-4" />
            ) : (
              <Search className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleInfo}
            className="min-h-10 min-w-10 inline-flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors"
            title="Course chat info"
            aria-label="Course chat info"
          >
            <Info className="w-4 h-4" />
          </button>
        </div>
      </div>

      {searchActive && (
        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!e.target.value.trim()) {
                onSearchMessages('');
              }
            }}
            placeholder="Search messages, code snippets, or sender name..."
            className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
          >
            Search
          </button>
        </form>
      )}
    </div>
  );
}
