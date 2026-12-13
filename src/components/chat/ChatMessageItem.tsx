'use client';

import React, { useState } from 'react';
import {
  Reply,
  Smile,
  MoreVertical,
  Pin,
  Edit2,
  Trash2,
  Flag,
  Ban,
  ExternalLink,
  Megaphone,
  HelpCircle,
  CheckCircle2,
  ShieldCheck,
  Code2,
  Link as LinkIcon,
} from 'lucide-react';
import { getFileUrl } from '@/lib/api/client';
import { isSafeHttpUrl } from '@/lib/validations/chat';
import { ChatMessageItem as MessageType, ChatMessageType, UserRole } from '@/types';
import CodeBlock from './CodeBlock';
import EmojiPicker from './EmojiPicker';

interface ChatMessageItemProps {
  message: MessageType;
  currentUserId: number;
  currentUserRole: UserRole;
  isBlocked: boolean;
  isQuestionResolved?: boolean;
  onReply: (message: MessageType) => void;
  onEdit: (message: MessageType) => void;
  onDelete: (message: MessageType) => void;
  onPin: (message: MessageType) => void;
  onAcceptSolution?: (message: MessageType) => void;
  onVerifySolution?: (message: MessageType) => void;
  onToggleReaction: (message: MessageType, emoji: string, reactedByMe: boolean) => void;
  onReport: (message: MessageType) => void;
  onBlockStudent: (message: MessageType) => void;
}

const URL_SPLIT_REGEX = /(https?:\/\/[^\s<>"']+)/g;

function SafeTextWithLinks({ text }: { text: string }) {
  const parts = text.split(URL_SPLIT_REGEX);
  return (
    <span className="whitespace-pre-wrap break-words">
      {parts.map((part, idx) => {
        if (part.startsWith('http://') || part.startsWith('https://')) {
          if (isSafeHttpUrl(part)) {
            return (
              <a
                key={idx}
                href={part}
                target="_blank"
                rel="noopener noreferrer"
                className="text-indigo-600 underline hover:text-indigo-800 break-all"
              >
                {part}
              </a>
            );
          }
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </span>
  );
}

const TYPE_META: Record<
  ChatMessageType,
  { label: string; className: string; icon?: typeof HelpCircle } | null
> = {
  text: null,
  code: {
    label: 'Code Snippet',
    className: 'bg-slate-800 text-slate-100',
    icon: Code2,
  },
  question: {
    label: 'Technical Doubt',
    className: 'bg-amber-100 text-amber-800',
    icon: HelpCircle,
  },
  solution: {
    label: 'Solution',
    className: 'bg-emerald-100 text-emerald-800',
    icon: CheckCircle2,
  },
  resource: {
    label: 'Resource Link',
    className: 'bg-blue-100 text-blue-800',
    icon: LinkIcon,
  },
  announcement: {
    label: 'Announcement',
    className: 'bg-indigo-600 text-white',
    icon: Megaphone,
  },
};

export default function ChatMessageItem({
  message,
  currentUserId,
  currentUserRole,
  isBlocked,
  isQuestionResolved = false,
  onReply,
  onEdit,
  onDelete,
  onPin,
  onAcceptSolution,
  onVerifySolution,
  onToggleReaction,
  onReport,
  onBlockStudent,
}: ChatMessageItemProps) {
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const isMine = message.sender_id === currentUserId;
  const isTeacherMsg = message.sender_role === 'teacher';
  const isAnnouncement = message.message_type === 'announcement';
  const typeBadge = TYPE_META[message.message_type];
  const TypeIcon = typeBadge?.icon;

  const initials = message.sender_name
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const canDelete = isMine || currentUserRole === 'teacher';
  const canEdit = isMine && !message.is_deleted && !isBlocked;
  const canPin = currentUserRole === 'teacher' && !message.is_deleted;
  const canReport =
    currentUserRole === 'student' && !isMine && !message.is_deleted && !isBlocked;
  const canBlock =
    currentUserRole === 'teacher' &&
    message.sender_role === 'student' &&
    !isMine;
  const isSolutionCandidate =
    !message.is_deleted &&
    (message.parent_message_id !== null || message.message_type === 'solution');
  const canAcceptSolution =
    Boolean(onAcceptSolution) &&
    isSolutionCandidate &&
    !isBlocked &&
    (currentUserRole === 'teacher' ||
      (message.parent_message_id !== null &&
        message.parent_sender_id === currentUserId));
  const canVerifySolution =
    Boolean(onVerifySolution) &&
    isSolutionCandidate &&
    currentUserRole === 'teacher';

  const cardSurface = message.is_deleted
    ? 'bg-slate-100/70 border-slate-200 text-slate-400 italic'
    : message.is_accepted_solution
    ? 'bg-emerald-50/75 border-emerald-300 shadow-2xs'
    : message.is_verified_solution
    ? 'bg-indigo-50/60 border-indigo-300 shadow-2xs'
    : message.is_pinned || isAnnouncement
    ? 'bg-indigo-50/70 border-indigo-200 shadow-2xs'
    : isMine
    ? 'bg-indigo-50/40 border-indigo-200/80'
    : 'bg-white border-slate-200/90';

  return (
    <div
      id={`chat-msg-${message.id}`}
      className={`group rounded-2xl border p-3.5 sm:p-4 transition-colors ${cardSurface}`}
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden">
          {message.sender_avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={getFileUrl(message.sender_avatar_url) || ''}
              alt={message.sender_name}
              className="w-full h-full object-cover"
            />
          ) : (
            initials
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          {/* Sender Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-bold text-slate-900">
                {message.sender_name}
              </span>
              {isTeacherMsg && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase tracking-wider">
                  Teacher
                </span>
              )}
              {isMine && (
                <span className="px-1.5 py-0.5 rounded-md bg-indigo-100 text-indigo-700 text-[10px] font-semibold">
                  You
                </span>
              )}
              {typeBadge && !message.is_deleted && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold ${typeBadge.className}`}
                >
                  {TypeIcon && <TypeIcon className="w-3 h-3" />}
                  {typeBadge.label}
                </span>
              )}
              {message.is_pinned && !message.is_deleted && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-semibold">
                  <Pin className="w-3 h-3" />
                  Pinned
                </span>
              )}
              {isQuestionResolved && !message.is_deleted && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-semibold">
                  <CheckCircle2 className="w-3 h-3" />
                  Doubt Resolved
                </span>
              )}
              {message.is_accepted_solution && !message.is_deleted && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-semibold">
                  <CheckCircle2 className="w-3 h-3" />
                  Accepted Solution
                </span>
              )}
              {message.is_verified_solution && !message.is_deleted && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-semibold">
                  <ShieldCheck className="w-3 h-3" />
                  Verified by Teacher
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <span>
                {new Date(message.created_at).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                ·{' '}
                {new Date(message.created_at).toLocaleDateString([], {
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
              {message.is_edited && !message.is_deleted && (
                <span className="italic">(edited)</span>
              )}
            </div>
          </div>

          {/* Reply Reference */}
          {message.reply_preview && !message.is_deleted && (
            <div className="px-3 py-1.5 rounded-xl bg-slate-100/90 border-l-2 border-indigo-400 text-xs text-slate-600">
              <span className="font-semibold text-slate-800">
                Replying to {message.reply_preview.sender_name}:
              </span>{' '}
              <span className="line-clamp-1">
                {message.reply_preview.content}
              </span>
            </div>
          )}

          {/* Message Body */}
          {message.content && (
            <div className="text-sm text-slate-800 leading-relaxed">
              {message.is_deleted ? (
                <span>{message.content}</span>
              ) : (
                <SafeTextWithLinks text={message.content} />
              )}
            </div>
          )}

          {/* Formatted Code Snippet */}
          {message.code_snippet && !message.is_deleted && (
            <CodeBlock
              code={message.code_snippet}
              language={message.code_language}
            />
          )}

          {/* Safe External Resource Link */}
          {message.resource_url &&
            !message.is_deleted &&
            isSafeHttpUrl(message.resource_url) && (
              <a
                href={message.resource_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-indigo-200 bg-white hover:bg-indigo-50/70 text-xs font-medium text-indigo-700 max-w-full transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{message.resource_url}</span>
              </a>
            )}

          {/* Reactions & Actions Row */}
          {!message.is_deleted && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {message.reactions.map((rx) => (
                  <button
                    key={rx.emoji}
                    type="button"
                    disabled={isBlocked}
                    onClick={() =>
                      onToggleReaction(message, rx.emoji, rx.reacted_by_me)
                    }
                    className={`px-2 py-0.5 rounded-full border text-xs inline-flex items-center gap-1 transition-colors ${
                      rx.reacted_by_me
                        ? 'bg-indigo-100 border-indigo-300 text-indigo-800 font-semibold'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    } disabled:opacity-60`}
                  >
                    <span>{rx.emoji}</span>
                    <span>{rx.count}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 relative">
                {!isBlocked && (
                  <>
                    <button
                      type="button"
                      onClick={() => onReply(message)}
                      className="px-2 py-1 rounded-lg text-xs text-slate-500 hover:text-indigo-600 hover:bg-slate-100 inline-flex items-center gap-1"
                      title="Reply"
                    >
                      <Reply className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Reply</span>
                    </button>

                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setEmojiOpen((o) => !o);
                          setMenuOpen(false);
                        }}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100"
                        title="Add reaction"
                        aria-label="Add reaction"
                      >
                        <Smile className="w-3.5 h-3.5" />
                      </button>
                      {emojiOpen && (
                        <div className="absolute right-0 bottom-9 z-30 max-w-[calc(100vw-3rem)]">
                          <EmojiPicker
                            onSelect={(emoji) => {
                              const existing = message.reactions.find(
                                (r) => r.emoji === emoji
                              );
                              onToggleReaction(
                                message,
                                emoji,
                                Boolean(existing?.reacted_by_me)
                              );
                              setEmojiOpen(false);
                            }}
                          />
                        </div>
                      )}
                    </div>
                  </>
                )}

                {(canEdit ||
                  canDelete ||
                  canPin ||
                  canAcceptSolution ||
                  canVerifySolution ||
                  canReport ||
                  canBlock) && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen((o) => !o);
                        setEmojiOpen(false);
                      }}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                      title="More actions"
                      aria-label="More actions"
                    >
                      <MoreVertical className="w-3.5 h-3.5" />
                    </button>

                    {menuOpen && (
                      <div className="absolute right-0 bottom-8 z-30 w-48 bg-white rounded-xl border border-slate-200 shadow-lg py-1 text-xs">
                        {canAcceptSolution && onAcceptSolution && (
                          <button
                            type="button"
                            onClick={() => {
                              setMenuOpen(false);
                              onAcceptSolution(message);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-emerald-50 flex items-center gap-2 text-emerald-700 font-medium"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {message.is_accepted_solution
                              ? 'Unmark Accepted'
                              : 'Accept Solution'}
                          </button>
                        )}
                        {canVerifySolution && onVerifySolution && (
                          <button
                            type="button"
                            onClick={() => {
                              setMenuOpen(false);
                              onVerifySolution(message);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-indigo-50 flex items-center gap-2 text-indigo-700 font-medium"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            {message.is_verified_solution
                              ? 'Remove Verification'
                              : 'Verify Solution'}
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setMenuOpen(false);
                              onEdit(message);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700"
                          >
                            <Edit2 className="w-3.5 h-3.5" /> Edit Message
                          </button>
                        )}
                        {canPin && (
                          <button
                            type="button"
                            onClick={() => {
                              setMenuOpen(false);
                              onPin(message);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-indigo-700"
                          >
                            <Pin className="w-3.5 h-3.5" />
                            {message.is_pinned ? 'Unpin Message' : 'Pin Message'}
                          </button>
                        )}
                        {canReport && (
                          <button
                            type="button"
                            onClick={() => {
                              setMenuOpen(false);
                              onReport(message);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-amber-50 flex items-center gap-2 text-amber-700"
                          >
                            <Flag className="w-3.5 h-3.5" /> Report Message
                          </button>
                        )}
                        {canBlock && (
                          <button
                            type="button"
                            onClick={() => {
                              setMenuOpen(false);
                              onBlockStudent(message);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-red-50 flex items-center gap-2 text-red-700"
                          >
                            <Ban className="w-3.5 h-3.5" /> Block from Chat
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => {
                              setMenuOpen(false);
                              onDelete(message);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-red-50 flex items-center gap-2 text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Delete Message
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
