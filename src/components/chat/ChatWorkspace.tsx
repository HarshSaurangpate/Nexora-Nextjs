'use client';

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { toast } from 'react-toastify';
import {
  Pin,
  X,
  BookOpen,
  Users,
  User as UserIcon,
  ShieldCheck,
  History,
  MessageCircle,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import { useCourseChatRealtime } from '@/hooks/useCourseChatRealtime';
import {
  ChatCourseSummary,
  ChatMessageItem as MessageType,
  ChatMessageType,
  ChatRealtimeEvent,
  UserRole,
} from '@/types';
import Loader from '@/components/common/Loader';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import ChatRoomList from './ChatRoomList';
import ChatHeader from './ChatHeader';
import ChatMessageItem from './ChatMessageItem';
import MessageComposer from './MessageComposer';
import ChatEmptyState from './ChatEmptyState';
import ReportMessageDialog from './ReportMessageDialog';
import BlockStudentDialog, { BlockTargetStudent } from './BlockStudentDialog';
import ModerationPanel from './ModerationPanel';

interface RoomOpenResponse {
  room: { id: number; course_id: number };
  course: {
    id: number;
    title: string;
    course_code: string;
    category: string | null;
    description: string | null;
    teacher_id: number;
    teacher_name: string;
    member_count: number;
    online_count: number;
  };
  pinned_messages: MessageType[];
  messages: MessageType[];
  has_more: boolean;
  is_blocked: boolean;
  block_reason: string | null;
}

export default function ChatWorkspace({ role }: { role: UserRole }) {
  const { user, selectedCourse } = useAuth();

  const [courses, setCourses] = useState<ChatCourseSummary[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);
  const [mobileShowChat, setMobileShowChat] = useState(false);

  const [roomInfo, setRoomInfo] = useState<RoomOpenResponse['course'] | null>(
    null
  );
  const [messages, setMessages] = useState<MessageType[]>([]);
  const [pinnedMessages, setPinnedMessages] = useState<MessageType[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingRoom, setLoadingRoom] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [isBlocked, setIsBlocked] = useState(false);
  const [blockReason, setBlockReason] = useState<string | null>(null);

  const [searchActive, setSearchActive] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<MessageType[] | null>(
    null
  );

  const [infoOpen, setInfoOpen] = useState(false);
  const [moderationOpen, setModerationOpen] = useState(false);

  const [replyTo, setReplyTo] = useState<MessageType | null>(null);
  const [editingMessage, setEditingMessage] = useState<MessageType | null>(
    null
  );
  const [reportTarget, setReportTarget] = useState<MessageType | null>(null);
  const [blockTarget, setBlockTarget] = useState<BlockTargetStudent | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] = useState<MessageType | null>(null);
  const [deleting, setDeleting] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const latestIdRef = useRef<number>(0);

  useEffect(() => {
    latestIdRef.current =
      messages.length > 0 ? messages[messages.length - 1].id : 0;
  }, [messages]);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  }, []);

  const refreshCourseSummaries = useCallback(async () => {
    try {
      const res = await apiClient.get<ChatCourseSummary[]>('/chat/courses');
      if (res.success && res.data) {
        setCourses(res.data);
      }
    } catch {
      // silent refresh error
    }
  }, []);

  // Load user's courses for chat sidebar
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<ChatCourseSummary[]>('/chat/courses');
        if (active && res.success && res.data) {
          const list = res.data;
          setCourses(list);
          if (list.length > 0) {
            const preferred =
              selectedCourse?.id &&
              list.some((c) => c.course_id === selectedCourse.id)
                ? selectedCourse.id
                : list[0].course_id;
            setSelectedCourseId(preferred);
          }
        }
      } catch (err) {
        if (active) {
          toast.error(
            extractErrorMessage(err, 'Failed to load course chat communities')
          );
        }
      } finally {
        if (active) setLoadingCourses(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedCourse?.id]);

  // Open selected course chat room
  const openRoom = useCallback(
    async (courseId: number) => {
      setLoadingRoom(true);
      setSearchResults(null);
      setSearchQuery('');
      setSearchActive(false);
      setReplyTo(null);
      setEditingMessage(null);
      try {
        const res = await apiClient.get<RoomOpenResponse>(
          `/chat/rooms/${courseId}`
        );
        if (res.success && res.data) {
          setRoomInfo(res.data.course);
          setMessages(res.data.messages || []);
          setPinnedMessages(res.data.pinned_messages || []);
          setHasMore(Boolean(res.data.has_more));
          setIsBlocked(Boolean(res.data.is_blocked));
          setBlockReason(res.data.block_reason || null);
          setCourses((prev) =>
            prev.map((c) =>
              c.course_id === courseId ? { ...c, unread_count: 0 } : c
            )
          );
          scrollToBottom();
        }
      } catch (err) {
        toast.error(extractErrorMessage(err, 'Unable to open course chat'));
      } finally {
        setLoadingRoom(false);
      }
    },
    [scrollToBottom]
  );

  useEffect(() => {
    if (!selectedCourseId) return;
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) {
        void openRoom(selectedCourseId);
      }
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [selectedCourseId, openRoom]);

  // Real-time SSE updates + duplicate-safe merge
  const handleRealtimeEvent = useCallback(
    (event: ChatRealtimeEvent) => {
      if (event.type === 'message:created') {
        const incoming = event.message;
        setMessages((prev) => {
          if (prev.some((m) => m.id === incoming.id)) return prev;
          return [...prev, incoming];
        });
        scrollToBottom();
        if (selectedCourseId) {
          apiClient
            .post(`/chat/rooms/${selectedCourseId}/read`, {
              lastReadMessageId: incoming.id,
            })
            .catch(() => undefined);
        }
        refreshCourseSummaries();
      } else if (event.type === 'message:updated') {
        const updated = event.message;
        setMessages((prev) =>
          prev.map((m) => (m.id === updated.id ? updated : m))
        );
        setPinnedMessages((prev) =>
          prev.map((m) => (m.id === updated.id ? updated : m))
        );
      } else if (event.type === 'message:deleted') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === event.messageId
              ? {
                  ...m,
                  is_deleted: true,
                  is_pinned: false,
                  content: 'This message was deleted.',
                  code_snippet: null,
                  resource_url: null,
                  reactions: [],
                }
              : m
          )
        );
        setPinnedMessages((prev) =>
          prev.filter((m) => m.id !== event.messageId)
        );
        refreshCourseSummaries();
      } else if (event.type === 'message:pinned') {
        const pinnedMsg = event.message;
        setMessages((prev) =>
          prev.map((m) => (m.id === pinnedMsg.id ? pinnedMsg : m))
        );
        setPinnedMessages((prev) => {
          if (pinnedMsg.is_pinned) {
            const exists = prev.some((m) => m.id === pinnedMsg.id);
            return exists
              ? prev.map((m) => (m.id === pinnedMsg.id ? pinnedMsg : m))
              : [pinnedMsg, ...prev];
          }
          return prev.filter((m) => m.id !== pinnedMsg.id);
        });
      } else if (event.type === 'reaction:updated') {
        if (selectedCourseId) {
          const id = event.messageId;
          apiClient
            .get<{ messages: MessageType[] }>(
              `/chat/rooms/${selectedCourseId}/messages?afterId=${id - 1}&limit=1`
            )
            .then((res) => {
              const refreshed = res.data?.messages?.find((m) => m.id === id);
              if (refreshed) {
                setMessages((prev) =>
                  prev.map((m) => (m.id === id ? refreshed : m))
                );
              }
            })
            .catch(() => undefined);
        }
      } else if (event.type === 'presence:update') {
        setRoomInfo((prev) =>
          prev && prev.id === event.courseId
            ? { ...prev, online_count: event.onlineCount }
            : prev
        );
      } else if (event.type === 'moderation:block_changed') {
        if (user?.id === event.studentId) {
          setIsBlocked(event.blocked);
          setBlockReason(event.reason ?? null);
          if (event.blocked) {
            toast.error('You have been blocked from posting in this course chat.');
          } else {
            toast.success('You have been unblocked in this course chat.');
          }
        }
        refreshCourseSummaries();
      }
    },
    [selectedCourseId, user?.id, scrollToBottom, refreshCourseSummaries]
  );

  const handleReconnectSync = useCallback(
    async (afterId: number) => {
      if (!selectedCourseId) return;
      try {
        const res = await apiClient.get<{ messages: MessageType[] }>(
          `/chat/rooms/${selectedCourseId}/messages?afterId=${afterId}&limit=50`
        );
        const incoming = res.data?.messages || [];
        if (incoming.length > 0) {
          setMessages((prev) => {
            const existingIds = new Set(prev.map((m) => m.id));
            const uniqueNew = incoming.filter((m) => !existingIds.has(m.id));
            return uniqueNew.length > 0 ? [...prev, ...uniqueNew] : prev;
          });
          scrollToBottom();
        }
        refreshCourseSummaries();
      } catch {
        // ignore transient sync failure
      }
    },
    [selectedCourseId, scrollToBottom, refreshCourseSummaries]
  );

  const { connectionStatus, isOffline } = useCourseChatRealtime({
    courseId: selectedCourseId,
    getLatestMessageId: () => latestIdRef.current,
    onEvent: handleRealtimeEvent,
    onReconnectSync: handleReconnectSync,
  });

  const handleLoadOlder = async () => {
    if (!selectedCourseId || messages.length === 0 || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const oldestId = messages[0].id;
      const res = await apiClient.get<{
        messages: MessageType[];
        hasMore: boolean;
      }>(`/chat/rooms/${selectedCourseId}/messages?beforeId=${oldestId}&limit=30`);
      if (res.success && res.data) {
        const older = res.data.messages || [];
        setMessages((prev) => {
          const seen = new Set(prev.map((m) => m.id));
          return [...older.filter((m) => !seen.has(m.id)), ...prev];
        });
        setHasMore(Boolean(res.data.hasMore));
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load older messages'));
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleSearchMessages = async (query: string) => {
    setSearchQuery(query);
    if (!selectedCourseId || query.trim().length < 2) {
      setSearchResults(null);
      return;
    }
    try {
      const res = await apiClient.get<MessageType[]>(
        `/chat/rooms/${selectedCourseId}/search?q=${encodeURIComponent(query.trim())}`
      );
      if (res.success && res.data) {
        setSearchResults(res.data);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Search failed'));
    }
  };

  const handleSendMessage = async (payload: {
    message_type: ChatMessageType;
    content: string;
    parent_message_id?: number | null;
    code_language?: string | null;
    code_snippet?: string | null;
    resource_url?: string | null;
  }): Promise<boolean> => {
    if (!selectedCourseId) return false;
    try {
      const res = await apiClient.post<MessageType>(
        `/chat/rooms/${selectedCourseId}/messages`,
        payload
      );
      if (res.success && res.data) {
        const created = res.data;
        setMessages((prev) =>
          prev.some((m) => m.id === created.id) ? prev : [...prev, created]
        );
        scrollToBottom();
        refreshCourseSummaries();
        return true;
      }
      return false;
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to send message'));
      return false;
    }
  };

  const handleSaveEdit = async (
    messageId: number,
    payload: {
      content: string;
      code_language?: string | null;
      code_snippet?: string | null;
      resource_url?: string | null;
    }
  ): Promise<boolean> => {
    try {
      const res = await apiClient.patch<MessageType>(
        `/chat/messages/${messageId}`,
        payload
      );
      if (res.success && res.data) {
        const updated = res.data;
        setMessages((prev) =>
          prev.map((m) => (m.id === updated.id ? updated : m))
        );
        toast.success('Message updated');
        return true;
      }
      return false;
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to edit message'));
      return false;
    }
  };

  const handleDeleteMessage = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiClient.delete(`/chat/messages/${deleteTarget.id}`);
      toast.success('Message deleted');
      setMessages((prev) =>
        prev.map((m) =>
          m.id === deleteTarget.id
            ? {
                ...m,
                is_deleted: true,
                is_pinned: false,
                content: 'This message was deleted.',
                code_snippet: null,
                resource_url: null,
                reactions: [],
              }
            : m
        )
      );
      setPinnedMessages((prev) =>
        prev.filter((m) => m.id !== deleteTarget.id)
      );
      setDeleteTarget(null);
      refreshCourseSummaries();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete message'));
    } finally {
      setDeleting(false);
    }
  };

  const handlePinMessage = async (msg: MessageType) => {
    try {
      const res = await apiClient.post<MessageType>(
        `/chat/messages/${msg.id}/pin`
      );
      if (res.success && res.data) {
        const updated = res.data;
        toast.success(updated.is_pinned ? 'Message pinned' : 'Message unpinned');
        setMessages((prev) =>
          prev.map((m) => (m.id === updated.id ? updated : m))
        );
        setPinnedMessages((prev) =>
          updated.is_pinned
            ? [updated, ...prev.filter((m) => m.id !== updated.id)]
            : prev.filter((m) => m.id !== updated.id)
        );
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update pin status'));
    }
  };

  const handleToggleReaction = async (
    msg: MessageType,
    emoji: string,
    reactedByMe: boolean
  ) => {
    try {
      const res = reactedByMe
        ? await apiClient.delete<MessageType>(
            `/chat/messages/${msg.id}/reactions?emoji=${encodeURIComponent(emoji)}`
          )
        : await apiClient.post<MessageType>(
            `/chat/messages/${msg.id}/reactions`,
            { emoji }
          );
      if (res.success && res.data) {
        setMessages((prev) =>
          prev.map((m) => (m.id === msg.id ? res.data! : m))
        );
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update reaction'));
    }
  };

  const handleAcceptSolution = async (msg: MessageType) => {
    try {
      const res = await apiClient.post<MessageType>(
        `/chat/messages/${msg.id}/accept-solution`
      );
      if (res.success && res.data) {
        const updated = res.data;
        toast.success(
          updated.is_accepted_solution
            ? 'Marked as accepted solution'
            : 'Accepted solution removed'
        );
        setMessages((prev) =>
          prev.map((m) => (m.id === updated.id ? updated : m))
        );
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update accepted solution'));
    }
  };

  const handleVerifySolution = async (msg: MessageType) => {
    try {
      const res = await apiClient.post<MessageType>(
        `/chat/messages/${msg.id}/verify-solution`
      );
      if (res.success && res.data) {
        const updated = res.data;
        toast.success(
          updated.is_verified_solution
            ? 'Verified by Teacher badge added'
            : 'Teacher verification removed'
        );
        setMessages((prev) =>
          prev.map((m) => (m.id === updated.id ? updated : m))
        );
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to verify solution'));
    }
  };

  const resolvedQuestionIds = useMemo(() => {
    const ids = new Set<number>();
    for (const m of messages) {
      if (
        !m.is_deleted &&
        m.parent_message_id &&
        (m.is_accepted_solution || m.is_verified_solution)
      ) {
        ids.add(m.parent_message_id);
      }
    }
    return ids;
  }, [messages]);

  if (loadingCourses) {
    return <Loader text="Loading course communities..." />;
  }

  const activeCourseSummary = courses.find(
    (c) => c.course_id === selectedCourseId
  );
  const displayedMessages = searchResults !== null ? searchResults : messages;

  return (
    <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] overflow-hidden shadow-xl h-[calc(100dvh-7.5rem)] sm:h-[calc(100dvh-8.5rem)] min-h-[440px] flex relative">
      {/* 1. Course Chat List */}
      <div
        className={`w-full lg:w-80 shrink-0 h-full ${
          mobileShowChat ? 'hidden lg:block' : 'block'
        }`}
      >
        <ChatRoomList
          courses={courses}
          selectedCourseId={selectedCourseId}
          role={role}
          onSelectCourse={(cid) => {
            setSelectedCourseId(cid);
            setMobileShowChat(true);
          }}
        />
      </div>

      {/* 2. Main Conversation Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 h-full bg-[var(--nx-bg-primary)]/40 ${
          mobileShowChat ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {!selectedCourseId || !roomInfo ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
            <MessageCircle className="w-12 h-12 text-[var(--nx-accent-text)]/50 mb-3" />
            <h2 className="text-base font-bold text-[var(--nx-text-primary)]">
              No Course Community Selected
            </h2>
            <p className="text-xs sm:text-sm text-[var(--nx-text-secondary)] mt-1 max-w-sm">
              {courses.length === 0
                ? role === 'teacher'
                  ? 'Your assigned course communities will appear here.'
                  : 'Enroll in a course first to join its community chat.'
                : 'Select a course on the left to open its live community chat.'}
            </p>
          </div>
        ) : (
          <>
            <ChatHeader
              courseCode={roomInfo.course_code}
              courseTitle={roomInfo.title}
              memberCount={roomInfo.member_count}
              onlineCount={roomInfo.online_count}
              connectionStatus={connectionStatus}
              role={role}
              pendingReportsCount={
                activeCourseSummary?.pending_reports_count ?? 0
              }
              onBackMobile={() => setMobileShowChat(false)}
              onSearchMessages={handleSearchMessages}
              searchActive={searchActive}
              onToggleSearch={() => setSearchActive((s) => !s)}
              onToggleInfo={() => setInfoOpen((o) => !o)}
              onOpenModeration={() => setModerationOpen(true)}
            />

            {/* Pinned Announcements Strip */}
            {pinnedMessages.length > 0 && searchResults === null && (
              <div className="bg-amber-500/10 border-b border-amber-500/25 px-4 py-2 flex items-center justify-between gap-3 text-xs shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Pin className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                  <span className="font-semibold text-[#F59E0B] shrink-0">
                    Pinned ({pinnedMessages.length}):
                  </span>
                  <span className="text-[var(--nx-text-primary)] truncate">
                    {pinnedMessages[0].content}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setInfoOpen(true)}
                  className="text-[#F59E0B] font-semibold hover:underline shrink-0"
                >
                  View
                </button>
              </div>
            )}

            {/* Search Filter Banner */}
            {searchResults !== null && (
              <div className="bg-[var(--nx-pill-bg)] border-b border-[var(--nx-pill-border)] px-4 py-2 flex items-center justify-between text-xs text-[var(--nx-text-primary)] shrink-0">
                <span>
                  Found <strong>{searchResults.length}</strong> message(s)
                  matching &ldquo;{searchQuery}&rdquo;
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSearchResults(null);
                    setSearchQuery('');
                  }}
                  className="font-semibold text-[var(--nx-accent-text)] hover:underline"
                >
                  Clear Search
                </button>
              </div>
            )}

            {/* Messages Scroll Area */}
            {loadingRoom ? (
              <div className="flex-1 flex items-center justify-center">
                <Loader text="Loading conversation..." />
              </div>
            ) : displayedMessages.length === 0 ? (
              searchResults !== null ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-sm text-[var(--nx-text-secondary)]">
                  No messages matched &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                <ChatEmptyState />
              )
            ) : (
              <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-3">
                {hasMore && searchResults === null && (
                  <div className="text-center pb-2">
                    <button
                      type="button"
                      disabled={loadingOlder}
                      onClick={handleLoadOlder}
                      className="nx-btn nx-btn-secondary px-3.5 py-1.5 text-xs"
                    >
                      <History className="w-3.5 h-3.5 text-[var(--nx-accent-text)]" />
                      {loadingOlder ? 'Loading...' : 'Load older messages'}
                    </button>
                  </div>
                )}

                {displayedMessages.map((msg) => (
                  <ChatMessageItem
                    key={msg.id}
                    message={msg}
                    currentUserId={user?.id || 0}
                    currentUserRole={role}
                    isBlocked={isBlocked}
                    isQuestionResolved={resolvedQuestionIds.has(msg.id)}
                    onReply={(m) => {
                      setEditingMessage(null);
                      setReplyTo(m);
                    }}
                    onEdit={(m) => {
                      setReplyTo(null);
                      setEditingMessage(m);
                    }}
                    onDelete={(m) => setDeleteTarget(m)}
                    onPin={handlePinMessage}
                    onAcceptSolution={handleAcceptSolution}
                    onVerifySolution={handleVerifySolution}
                    onToggleReaction={handleToggleReaction}
                    onReport={(m) => setReportTarget(m)}
                    onBlockStudent={(m) =>
                      setBlockTarget({
                        courseId: m.course_id,
                        courseTitle: roomInfo.title,
                        studentId: m.sender_id,
                        studentName: m.sender_name,
                      })
                    }
                  />
                ))}
                <div ref={messagesEndRef} />
              </div>
            )}

            {/* Message Composer */}
            <MessageComposer
              courseId={selectedCourseId}
              role={role}
              isBlocked={isBlocked}
              blockReason={blockReason}
              isOffline={isOffline}
              replyTo={replyTo}
              editingMessage={editingMessage}
              onCancelReply={() => setReplyTo(null)}
              onCancelEdit={() => setEditingMessage(null)}
              onSendMessage={handleSendMessage}
              onSaveEdit={handleSaveEdit}
            />
          </>
        )}
      </div>

      {/* 3. Optional Chat Information Panel (Overlay Drawer on <lg, Inline Sidebar on lg+) */}
      {infoOpen && roomInfo && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/65 lg:hidden"
            onClick={() => setInfoOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 right-0 z-50 w-80 max-w-[88vw] lg:static lg:z-auto lg:w-80 border-l border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] h-dvh lg:h-full flex flex-col shrink-0 shadow-2xl lg:shadow-none pt-safe pb-safe lg:pt-0 lg:pb-0">
            <div className="p-4 border-b border-[var(--nx-border)] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--nx-text-primary)]">
                Course Community Info
              </h3>
              <button
                type="button"
                onClick={() => setInfoOpen(false)}
                className="min-h-10 min-w-10 inline-flex items-center justify-center rounded-xl text-[var(--nx-text-secondary)] hover:bg-[var(--nx-elevated)]"
                aria-label="Close info panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
            <div className="space-y-2">
              <span className="px-2 py-0.5 rounded-md bg-[var(--nx-pill-bg)] border border-[var(--nx-pill-border)] text-[var(--nx-accent-text)] font-bold">
                {roomInfo.course_code}
              </span>
              <h4 className="text-sm font-bold text-[var(--nx-text-primary)]">
                {roomInfo.title}
              </h4>
              <p className="text-[var(--nx-text-secondary)] leading-relaxed">
                {roomInfo.description || 'Collaborative course discussion channel.'}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[var(--nx-card)] border border-[var(--nx-border)] space-y-2">
              <p className="flex items-center gap-2 text-[var(--nx-text-secondary)]">
                <UserIcon className="w-3.5 h-3.5 text-[var(--nx-accent-text)]" />
                Instructor: <strong className="text-[var(--nx-text-primary)]">{roomInfo.teacher_name}</strong>
              </p>
              <p className="flex items-center gap-2 text-[var(--nx-text-secondary)]">
                <Users className="w-3.5 h-3.5 text-[var(--nx-accent-text)]" />
                {roomInfo.member_count} enrolled members
              </p>
              <p className="flex items-center gap-2 text-[var(--nx-text-secondary)]">
                <BookOpen className="w-3.5 h-3.5 text-[#10B981]" />
                {roomInfo.online_count} recently active
              </p>
            </div>

            <div className="space-y-2">
              <h5 className="font-bold text-[var(--nx-text-primary)] flex items-center gap-1.5">
                <Pin className="w-3.5 h-3.5 text-[#F59E0B]" />
                Pinned Announcements ({pinnedMessages.length})
              </h5>
              {pinnedMessages.length === 0 ? (
                <p className="text-[var(--nx-text-secondary)]">No pinned messages yet.</p>
              ) : (
                <div className="space-y-2">
                  {pinnedMessages.map((pm) => (
                    <div
                      key={pm.id}
                      className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[var(--nx-text-secondary)]"
                    >
                      <p className="font-semibold text-[var(--nx-text-primary)]">
                        {pm.sender_name}
                      </p>
                      <p className="mt-0.5 break-words">{pm.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-3 rounded-xl bg-[var(--nx-pill-bg)] border border-[var(--nx-pill-border)] space-y-1.5 text-[var(--nx-text-secondary)]">
              <p className="font-bold text-[var(--nx-text-primary)] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[var(--nx-accent-text)]" />
                Community Guidelines
              </p>
              <ul className="list-disc pl-4 space-y-1">
                <li>Ask technical questions &amp; share clean code snippets.</li>
                <li>Be respectful — abusive language is automatically filtered.</li>
                <li>Report spam or harassment for instructor review.</li>
              </ul>
            </div>
          </div>
        </aside>
        </>
      )}

      {/* Dialogs & Moderation */}
      <ReportMessageDialog
        message={reportTarget}
        onClose={() => setReportTarget(null)}
      />

      <BlockStudentDialog
        target={blockTarget}
        onClose={() => setBlockTarget(null)}
        onBlocked={refreshCourseSummaries}
      />

      {role === 'teacher' && selectedCourseId && roomInfo && (
        <ModerationPanel
          isOpen={moderationOpen}
          onClose={() => setModerationOpen(false)}
          courseId={selectedCourseId}
          courseTitle={`${roomInfo.course_code} — ${roomInfo.title}`}
          onModerationChanged={() => {
            refreshCourseSummaries();
            if (selectedCourseId) openRoom(selectedCourseId);
          }}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteMessage}
        loading={deleting}
        title="Delete Message"
        message="Are you sure you want to delete this message from the course chat?"
        confirmText="Delete"
      />
    </div>
  );
}
