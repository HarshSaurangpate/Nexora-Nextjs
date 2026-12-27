'use client';

import React, { useState } from 'react';
import {
  Search,
  BookOpen,
  Lock,
  AlertTriangle,
  Users,
} from 'lucide-react';
import { getFileUrl } from '@/lib/api/client';
import { ChatCourseSummary, UserRole } from '@/types';

interface ChatRoomListProps {
  courses: ChatCourseSummary[];
  selectedCourseId: number | null;
  role: UserRole;
  onSelectCourse: (courseId: number) => void;
}

function formatShortTime(ts?: string | null): string {
  if (!ts) return '';
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  return sameDay
    ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export default function ChatRoomList({
  courses,
  selectedCourseId,
  role,
  onSelectCourse,
}: ChatRoomListProps) {
  const [search, setSearch] = useState('');

  const filtered = courses.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.title.toLowerCase().includes(q) ||
      c.course_code.toLowerCase().includes(q) ||
      (c.category || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex flex-col h-full bg-[var(--nx-bg-secondary)] border-r border-[var(--nx-border)]">
      <div className="p-4 border-b border-[var(--nx-border)] space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--nx-text-primary)]">
            Course Communities
          </h2>
          <span className="px-2 py-0.5 rounded-full bg-[var(--nx-pill-bg)] border border-[var(--nx-pill-border)] text-[var(--nx-accent-text)] text-xs font-semibold">
            {courses.length}
          </span>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search courses..."
            className="w-full pl-9 pr-3 py-2 nx-input text-xs sm:text-sm"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-[var(--nx-border)]">
        {filtered.length === 0 ? (
          <div className="p-6 text-center space-y-1.5">
            <p className="text-xs font-semibold text-[var(--nx-text-primary)]">
              {courses.length === 0
                ? role === 'teacher'
                  ? 'No Assigned Course Communities'
                  : 'No Enrolled Courses Yet'
                : 'No courses match your search.'}
            </p>
            {courses.length === 0 && (
              <p className="text-xs text-[var(--nx-text-secondary)]">
                {role === 'teacher'
                  ? 'Your assigned course communities will appear here once a course is assigned.'
                  : 'Enroll in a course to join its community chat.'}
              </p>
            )}
          </div>
        ) : (
          filtered.map((course) => {
            const active = course.course_id === selectedCourseId;
            return (
              <button
                key={course.course_id}
                type="button"
                onClick={() => onSelectCourse(course.course_id)}
                className={`w-full text-left p-3.5 flex items-start gap-3 transition-colors ${
                  active
                    ? 'bg-[var(--nx-pill-bg)] border-l-4 border-l-[#95ACC0]'
                    : 'hover:bg-[var(--nx-elevated)]/60'
                }`}
              >
                <div className="w-11 h-11 rounded-xl bg-white/95 border border-[var(--nx-border)] overflow-hidden flex items-center justify-center shrink-0">
                  {course.thumbnail_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={getFileUrl(course.thumbnail_url) || ''}
                      alt={course.course_code}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <BookOpen className="w-5 h-5 text-[var(--nx-accent-text)]" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-[var(--nx-pill-bg)] text-[var(--nx-accent-text)] border border-[var(--nx-pill-border)] text-[11px] font-bold">
                      {course.course_code}
                    </span>
                    <span className="text-[11px] text-[var(--nx-text-secondary)] shrink-0">
                      {formatShortTime(course.last_message_at)}
                    </span>
                  </div>

                  <p className="text-sm font-semibold text-[var(--nx-text-primary)] truncate mt-1">
                    {course.title}
                  </p>

                  <div className="flex items-center justify-between gap-2 mt-1">
                    <p className="text-xs text-[var(--nx-text-secondary)] truncate">
                      {course.last_message_preview ? (
                        <>
                          <span className="font-medium text-[var(--nx-text-primary)]">
                            {course.last_message_sender?.split(' ')[0]}:
                          </span>{' '}
                          {course.last_message_preview}
                        </>
                      ) : (
                        'No messages yet'
                      )}
                    </p>

                    {course.unread_count > 0 && !active && (
                      <span className="px-1.5 min-w-5 h-5 rounded-full bg-[#506375] text-white text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                        {course.unread_count > 99 ? '99+' : course.unread_count}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] text-[var(--nx-text-secondary)]">
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3 h-3" />
                      {course.member_count}
                    </span>
                    {course.online_count > 0 && (
                      <span className="inline-flex items-center gap-1 text-[#10B981] font-medium">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                        {course.online_count} active
                      </span>
                    )}
                    {course.is_blocked && (
                      <span className="inline-flex items-center gap-0.5 text-[#F43F5E] font-medium">
                        <Lock className="w-3 h-3" /> Blocked
                      </span>
                    )}
                    {role === 'teacher' &&
                      (course.pending_reports_count || 0) > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[#F59E0B] font-semibold">
                          <AlertTriangle className="w-3 h-3" />
                          {course.pending_reports_count} report
                          {course.pending_reports_count === 1 ? '' : 's'}
                        </span>
                      )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
