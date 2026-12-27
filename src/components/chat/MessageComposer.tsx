'use client';

import React, { useState, useEffect } from 'react';
import {
  Send,
  Smile,
  Code2,
  Link as LinkIcon,
  X,
  Lock,
  Edit2,
  Reply,
} from 'lucide-react';
import { ChatMessageItem, ChatMessageType, UserRole } from '@/types';
import EmojiPicker from './EmojiPicker';

interface MessageComposerProps {
  courseId: number;
  role: UserRole;
  isBlocked: boolean;
  blockReason?: string | null;
  isOffline: boolean;
  replyTo: ChatMessageItem | null;
  editingMessage: ChatMessageItem | null;
  onCancelReply: () => void;
  onCancelEdit: () => void;
  onSendMessage: (payload: {
    message_type: ChatMessageType;
    content: string;
    parent_message_id?: number | null;
    code_language?: string | null;
    code_snippet?: string | null;
    resource_url?: string | null;
  }) => Promise<boolean>;
  onSaveEdit: (
    messageId: number,
    payload: {
      content: string;
      code_language?: string | null;
      code_snippet?: string | null;
      resource_url?: string | null;
    }
  ) => Promise<boolean>;
}

const getDraftKey = (courseId: number) => `nexora_chat_draft_${courseId}`;

export default function MessageComposer({
  courseId,
  role,
  isBlocked,
  blockReason,
  isOffline,
  replyTo,
  editingMessage,
  onCancelReply,
  onCancelEdit,
  onSendMessage,
  onSaveEdit,
}: MessageComposerProps) {
  const [content, setContent] = useState('');
  const [messageType, setMessageType] = useState<ChatMessageType>('text');
  const [showCode, setShowCode] = useState(false);
  const [codeLanguage, setCodeLanguage] = useState('javascript');
  const [codeSnippet, setCodeSnippet] = useState('');
  const [showLink, setShowLink] = useState(false);
  const [resourceUrl, setResourceUrl] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [sending, setSending] = useState(false);

  // Restore saved draft when switching courses
  useEffect(() => {
    if (editingMessage) return;
    queueMicrotask(() => {
      try {
        const saved = window.localStorage.getItem(getDraftKey(courseId));
        setContent(saved || '');
      } catch {
        setContent('');
      }
      setCodeSnippet('');
      setResourceUrl('');
      setShowCode(false);
      setShowLink(false);
      setMessageType('text');
    });
  }, [courseId, editingMessage]);

  // Populate fields when entering edit mode
  useEffect(() => {
    if (!editingMessage) return;
    queueMicrotask(() => {
      setContent(editingMessage.content || '');
      setMessageType(editingMessage.message_type);
      if (editingMessage.code_snippet) {
        setShowCode(true);
        setCodeLanguage(editingMessage.code_language || 'javascript');
        setCodeSnippet(editingMessage.code_snippet);
      } else {
        setShowCode(false);
        setCodeSnippet('');
      }
      if (editingMessage.resource_url) {
        setShowLink(true);
        setResourceUrl(editingMessage.resource_url);
      } else {
        setShowLink(false);
        setResourceUrl('');
      }
    });
  }, [editingMessage]);

  const handleContentChange = (val: string) => {
    setContent(val);
    if (!editingMessage) {
      try {
        if (val) window.localStorage.setItem(getDraftKey(courseId), val);
        else window.localStorage.removeItem(getDraftKey(courseId));
      } catch {
        // ignore storage quota
      }
    }
  };

  const canSubmit =
    !isBlocked &&
    !isOffline &&
    !sending &&
    (Boolean(content.trim()) ||
      Boolean(showCode && codeSnippet.trim()) ||
      Boolean(showLink && resourceUrl.trim()));

  const submitForm = async () => {
    if (!canSubmit) return;
    setSending(true);
    try {
      if (editingMessage) {
        const ok = await onSaveEdit(editingMessage.id, {
          content: content.trim(),
          code_language: showCode && codeSnippet.trim() ? codeLanguage : null,
          code_snippet: showCode && codeSnippet.trim() ? codeSnippet : null,
          resource_url:
            showLink && resourceUrl.trim() ? resourceUrl.trim() : null,
        });
        if (ok) {
          setContent('');
          setCodeSnippet('');
          setResourceUrl('');
          setShowCode(false);
          setShowLink(false);
          onCancelEdit();
        }
      } else {
        const effectiveType: ChatMessageType =
          messageType === 'text' && showCode && codeSnippet.trim()
            ? 'code'
            : messageType === 'text' && showLink && resourceUrl.trim()
            ? 'resource'
            : messageType;

        const ok = await onSendMessage({
          message_type: effectiveType,
          content: content.trim(),
          parent_message_id: replyTo?.id ?? null,
          code_language: showCode && codeSnippet.trim() ? codeLanguage : null,
          code_snippet: showCode && codeSnippet.trim() ? codeSnippet : null,
          resource_url:
            showLink && resourceUrl.trim() ? resourceUrl.trim() : null,
        });
        if (ok) {
          setContent('');
          setCodeSnippet('');
          setResourceUrl('');
          setShowCode(false);
          setShowLink(false);
          setMessageType('text');
          onCancelReply();
          try {
            window.localStorage.removeItem(getDraftKey(courseId));
          } catch {
            // ignore
          }
        }
      }
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitForm();
    }
  };

  if (isBlocked) {
    return (
      <div className="bg-rose-500/15 border-t border-rose-500/30 p-4 flex items-start gap-3 shrink-0">
        <Lock className="w-5 h-5 text-[#F43F5E] shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-[var(--nx-text-primary)]">
          <p className="font-semibold text-[#F43F5E]">
            You have been blocked from posting in this course community chat.
          </p>
          {blockReason && (
            <p className="text-[var(--nx-text-secondary)] mt-0.5">Reason: {blockReason}</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[var(--nx-card)] border-t border-[var(--nx-border)] p-3 sm:p-4 space-y-2.5 shrink-0">
      {replyTo && !editingMessage && (
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[var(--nx-pill-bg)] border border-[var(--nx-pill-border)] text-xs text-[var(--nx-text-primary)]">
          <div className="flex items-center gap-1.5 min-w-0">
            <Reply className="w-3.5 h-3.5 text-[var(--nx-accent-text)] shrink-0" />
            <span className="truncate">
              Replying to <strong>{replyTo.sender_name}</strong>:{' '}
              {replyTo.content}
            </span>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            className="p-1 rounded hover:bg-[var(--nx-pill-hover)]/50"
            aria-label="Cancel reply"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {editingMessage && (
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-[#F59E0B]">
          <div className="flex items-center gap-1.5">
            <Edit2 className="w-3.5 h-3.5" />
            <span>Editing your message</span>
          </div>
          <button
            type="button"
            onClick={() => {
              onCancelEdit();
              setContent('');
            }}
            className="font-semibold underline"
          >
            Cancel
          </button>
        </div>
      )}

      {isOffline && (
        <div className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-[#F59E0B]">
          You are offline. Drafts are saved locally — reconnect to deliver your
          message.
        </div>
      )}

      {/* Message Type + Attachment Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {!editingMessage && (
            <select
              value={messageType}
              onChange={(e) =>
                setMessageType(e.target.value as ChatMessageType)
              }
              aria-label="Message type"
              className="px-2.5 py-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] text-xs font-medium text-[var(--nx-text-primary)]"
            >
              <option value="text">Discussion</option>
              <option value="question">Technical Doubt</option>
              <option value="solution">Solution</option>
              <option value="code">Code Snippet</option>
              <option value="resource">Resource Link</option>
              {role === 'teacher' && (
                <option value="announcement">Announcement</option>
              )}
            </select>
          )}

          <button
            type="button"
            onClick={() => setShowCode((s) => !s)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 transition-colors ${
              showCode
                ? 'bg-[var(--nx-accent-soft)] text-[var(--nx-accent-text)] border-[var(--nx-accent-border)]'
                : 'bg-[var(--nx-elevated)] border-[var(--nx-border)] text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            Code
          </button>

          <button
            type="button"
            onClick={() => setShowLink((s) => !s)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 transition-colors ${
              showLink
                ? 'bg-[#506375] text-white border-[var(--nx-border-light)]'
                : 'bg-[var(--nx-elevated)] border-[var(--nx-border)] text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]'
            }`}
          >
            <LinkIcon className="w-3.5 h-3.5" />
            Link
          </button>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setEmojiOpen((o) => !o)}
            className="p-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-elevated)] text-[var(--nx-text-secondary)] hover:text-[var(--nx-accent-text)]"
            title="Insert emoji"
            aria-label="Insert emoji"
          >
            <Smile className="w-4 h-4" />
          </button>
          {emojiOpen && (
            <div className="absolute right-0 bottom-10 z-30 max-w-[calc(100vw-2.5rem)]">
              <EmojiPicker
                onSelect={(emoji) => {
                  handleContentChange(content + emoji);
                  setEmojiOpen(false);
                }}
              />
            </div>
          )}
        </div>
      </div>

      {showCode && (
        <div className="p-2.5 rounded-xl bg-[#070C11] border border-[var(--nx-border)] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <select
              value={codeLanguage}
              onChange={(e) => setCodeLanguage(e.target.value)}
              className="px-2 py-1 rounded bg-[#131F2B] text-[var(--nx-accent-text)] text-xs font-mono border border-[var(--nx-pill-border)]"
            >
              <option value="javascript">JavaScript</option>
              <option value="typescript">TypeScript</option>
              <option value="python">Python</option>
              <option value="java">Java</option>
              <option value="c">C</option>
              <option value="cpp">C++</option>
              <option value="sql">SQL</option>
              <option value="bash">Bash / Linux</option>
              <option value="html">HTML / CSS</option>
            </select>
            <button
              type="button"
              onClick={() => {
                setShowCode(false);
                setCodeSnippet('');
              }}
              className="text-xs text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]"
            >
              Remove
            </button>
          </div>
          <textarea
            rows={4}
            value={codeSnippet}
            onChange={(e) => setCodeSnippet(e.target.value)}
            placeholder="Paste or type your code snippet here (indentation is preserved)..."
            className="w-full bg-[var(--nx-code-bg)] text-[var(--nx-code-text)] font-mono text-xs p-2.5 rounded-lg border border-[var(--nx-border)] focus:outline-none focus:border-[var(--nx-border-light)]"
          />
        </div>
      )}

      {showLink && (
        <div className="flex items-center gap-2">
          <input
            type="url"
            value={resourceUrl}
            onChange={(e) => setResourceUrl(e.target.value)}
            placeholder="https://docs.example.com/guide"
            className="flex-1 min-w-0 px-3 py-1.5 nx-input text-xs sm:text-sm"
          />
          <button
            type="button"
            onClick={() => {
              setShowLink(false);
              setResourceUrl('');
            }}
            className="text-xs text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]"
          >
            Remove
          </button>
        </div>
      )}

      <div className="flex items-end gap-2">
        <textarea
          rows={2}
          maxLength={4000}
          value={content}
          onChange={(e) => handleContentChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Message your course community... (Enter to send, Shift+Enter for new line)"
          className="flex-1 min-w-0 px-3 sm:px-3.5 py-2.5 nx-input text-sm resize-none"
        />
        <button
          type="button"
          disabled={!canSubmit}
          onClick={submitForm}
          className="nx-btn nx-btn-primary px-3.5 sm:px-4 min-h-11 text-sm shrink-0"
          aria-label={sending ? 'Sending' : editingMessage ? 'Save edit' : 'Send message'}
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">
            {sending ? 'Sending...' : editingMessage ? 'Save' : 'Send'}
          </span>
        </button>
      </div>
    </div>
  );
}
