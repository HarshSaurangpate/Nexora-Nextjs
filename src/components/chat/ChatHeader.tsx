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
      badgeClass: 'bg-emerald-500/15 text-[#10B981] border-emerald-500/30',
      online: true,
    },
    connecting: {
      label: 'Connecting...',
      badgeClass: 'bg-[var(--nx-accent-soft)] text-[var(--nx-accent-text)] border-[var(--nx-accent-border)]',
      online: true,
    },
    reconnecting: {
      label: 'Reconnecting...',
      badgeClass: 'bg-amber-500/15 text-[#F59E0B] border-amber-500/30',
      online: true,
    },
    offline: {
      label: 'Offline',
      badgeClass: 'bg-rose-500/15 text-[#F43F5E] border-rose-500/30',
      online: false,
    },
  };

  const st = statusConfig[connectionStatus];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchMessages(query);
  };

  return (
    <div className="bg-[var(--nx-card)] border-b border-[var(--nx-border)] px-3 sm:px-4 py-3 space-y-2.5 shrink-0">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBackMobile}
            className="lg:hidden min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-[var(--nx-text-secondary)] hover:bg-[var(--nx-elevated)] shrink-0"
            aria-label="Back to course list"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-[var(--nx-pill-bg)] border border-[var(--nx-pill-border)] text-[var(--nx-accent-text)] text-xs font-bold shrink-0">
                {courseCode}
              </span>
              <h2 className="text-sm sm:text-base font-bold text-[var(--nx-text-primary)] truncate">
                {courseTitle}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--nx-text-secondary)] mt-0.5">
              <span className="inline-flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-[var(--nx-accent-text)]" />
                {memberCount} member{memberCount === 1 ? '' : 's'}
              </span>
              {onlineCount > 0 && (
                <span className="inline-flex items-center gap-1 text-[#10B981] font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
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
              className="px-3 min-h-10 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-[#F59E0B] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Moderation</span>
              {pendingReportsCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#F59E0B] text-[#010408] text-[10px] font-bold">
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
            className={`min-h-10 min-w-10 inline-flex items-center justify-center rounded-xl border transition-colors ${
              searchActive
                ? 'bg-[var(--nx-pill-bg)] border-[var(--nx-pill-border)] text-[var(--nx-accent-text)]'
                : 'border-[var(--nx-border)] text-[var(--nx-text-secondary)] hover:bg-[var(--nx-elevated)] hover:text-[var(--nx-text-primary)]'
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
            className="min-h-10 min-w-10 inline-flex items-center justify-center rounded-xl border border-[var(--nx-border)] text-[var(--nx-text-secondary)] hover:bg-[var(--nx-elevated)] hover:text-[var(--nx-text-primary)] transition-colors"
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
            className="flex-1 min-w-0 px-3 py-2 nx-input text-xs sm:text-sm"
          />
          <button
            type="submit"
            className="nx-btn nx-btn-primary px-3.5 min-h-10 text-xs"
          >
            Search
          </button>
        </form>
      )}
    </div>
  );
}
