'use client';

import React, { useState, useEffect, useRef } from 'react';
import { toast } from 'react-toastify';
import ReactMarkdown from 'react-markdown';
import {
  Bot,
  Send,
  Plus,
  Trash2,
  MessageSquare,
  Sparkles,
  User,
  History,
  X,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import {
  apiClient,
  extractErrorMessage,
  streamAiChat,
} from '@/lib/api/client';
import { AIConversation } from '@/types';
import CodeBlock from '@/components/chat/CodeBlock';

const QUICK_PROMPTS = [
  'Explain recursion with a simple Python example',
  'Generate 5 practice MCQs on SQL normalization',
  'Create concise study notes on Binary Search Trees',
  'Explain Big-O time complexity in simple terms',
];

interface ChatMsg {
  id: string | number;
  role: 'user' | 'assistant';
  content: string;
  failedPrompt?: string;
}

export default function StudentAIChatPage() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<AIConversation[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingConvo, setLoadingConvo] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);

  const loadConversations = async () => {
    try {
      const res = await apiClient.get<AIConversation[]>('/ai/conversations');
      if (res.success) setConversations(res.data || []);
    } catch {
      // ignore initial error
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<AIConversation[]>('/ai/conversations');
        if (active && res.success) setConversations(res.data || []);
      } catch {
        // ignore initial error
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const selectConversation = async (id: number) => {
    setActiveId(id);
    setHistoryOpen(false);
    setLoadingConvo(true);
    try {
      const res = await apiClient.get<AIConversation>(
        `/ai/conversations/${id}`
      );
      if (res.success && res.data) {
        setMessages(
          (res.data.messages || []).map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
          }))
        );
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load conversation'));
    } finally {
      setLoadingConvo(false);
    }
  };

  const handleNewChat = () => {
    setActiveId(null);
    setMessages([]);
    setInput('');
    setHistoryOpen(false);
  };

  const handleDeleteConversation = async (
    e: React.MouseEvent,
    id: number
  ) => {
    e.stopPropagation();
    try {
      await apiClient.delete(`/ai/conversations/${id}`);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeId === id) {
        handleNewChat();
      }
      toast.success('Conversation deleted');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete conversation'));
    }
  };

  const handleSend = async (promptText: string | null = null) => {
    const text = (promptText ?? input).trim();
    if (!text || sending) return;

    if (!promptText) setInput('');
    setSending(true);

    const uid =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : String(messages.length + 1);
    const tempUserMsg: ChatMsg = {
      id: `user-${uid}`,
      role: 'user',
      content: text,
    };
    const tempAiId = `ai-${uid}`;
    const tempAiMsg: ChatMsg = {
      id: tempAiId,
      role: 'assistant',
      content: '',
    };

    setMessages((prev) => [...prev, tempUserMsg, tempAiMsg]);

    await streamAiChat(text, activeId, {
      onChunk: (chunk) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempAiId ? { ...m, content: m.content + chunk } : m
          )
        );
      },
      onDone: (event) => {
        if (!activeId && event.conversation_id) {
          setActiveId(event.conversation_id);
        }
        loadConversations();
        setSending(false);
      },
      onError: (err) => {
        toast.error(err.message || 'AI response failed');
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempAiId
              ? {
                  ...m,
                  content: 'Sorry, I encountered an error generating a response.',
                  failedPrompt: text,
                }
              : m
          )
        );
        setSending(false);
      },
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const renderSidebarBody = () => (
    <>
      <div className="p-3.5 border-b border-[var(--nx-border)] flex items-center gap-2">
        <button
          type="button"
          onClick={handleNewChat}
          className="flex-1 min-h-11 px-3 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors"
        >
          <Plus className="w-4 h-4" />
          New Chat
        </button>
        <button
          type="button"
          onClick={() => setHistoryOpen(false)}
          className="md:hidden min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-[var(--nx-text-secondary)] hover:bg-[var(--nx-elevated)]"
          aria-label="Close history"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {conversations.length === 0 ? (
          <p className="text-xs text-[var(--nx-text-secondary)] text-center py-6 px-3">
            Your previous AI study sessions will appear here.
          </p>
        ) : (
          conversations.map((c) => (
            <div
              key={c.id}
              onClick={() => selectConversation(c.id)}
              className={`group flex items-center justify-between gap-2 px-3 min-h-11 rounded-xl cursor-pointer text-sm transition-colors border ${
                activeId === c.id
                  ? 'bg-[#8B5CF6]/15 border-[#8B5CF6]/30 text-[#A78BFA] font-medium'
                  : 'border-transparent text-[var(--nx-text-secondary)] hover:bg-[var(--nx-elevated)] hover:text-[var(--nx-text-primary)]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <MessageSquare className="w-4 h-4 shrink-0 text-[#22D3EE]/80" />
                <span className="truncate text-xs">{c.title}</span>
              </div>
              <button
                type="button"
                onClick={(e) => handleDeleteConversation(e, c.id)}
                className="opacity-100 md:opacity-0 md:group-hover:opacity-100 min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg text-[var(--nx-text-secondary)] hover:text-[#F43F5E] hover:bg-rose-500/10 transition-opacity shrink-0"
                title="Delete conversation"
                aria-label="Delete conversation"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </>
  );

  return (
    <div className="h-[calc(100dvh-7.5rem)] md:h-[calc(100dvh-8.5rem)] min-h-[420px] bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] overflow-hidden flex flex-col md:flex-row relative shadow-xl">
      {/* Desktop Left Conversations Sidebar */}
      <div className="hidden md:flex md:w-72 border-r border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] flex-col shrink-0">
        {renderSidebarBody()}
      </div>

      {/* Mobile Slide-Over Conversations Drawer */}
      {historyOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/65"
            onClick={() => setHistoryOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-dvh pt-safe pb-safe bg-[var(--nx-bg-secondary)] border-r border-[var(--nx-border)] flex flex-col shadow-2xl">
            {renderSidebarBody()}
          </aside>
        </div>
      )}

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--nx-bg-primary)]/40">
        <div className="px-3 sm:px-5 py-3 border-b border-[var(--nx-border)] flex items-center justify-between gap-2 bg-[var(--nx-card)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#22D3EE] text-[#0B1020] flex items-center justify-center shrink-0">
              <Bot className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold text-[var(--nx-text-primary)] truncate">
                  NEXORA AI Assistant
                </h1>
                <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-[#22D3EE]/15 border border-[#22D3EE]/30 text-[#22D3EE] text-[10px] font-bold uppercase tracking-wider">
                  AI Tutor
                </span>
              </div>
              <p className="text-[11px] text-[var(--nx-text-secondary)] truncate">
                Learn Beyond Boundaries — Explanations, notes, MCQs &amp; code debugging
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 md:hidden shrink-0">
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="min-h-10 px-2.5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-elevated)] text-xs font-semibold text-[var(--nx-text-primary)] hover:border-[#8B5CF6]/50 inline-flex items-center gap-1.5"
              aria-label="Open chat history"
            >
              <History className="w-4 h-4 text-[#22D3EE]" />
              <span>History</span>
            </button>
            <button
              type="button"
              onClick={handleNewChat}
              className="min-h-10 min-w-10 inline-flex items-center justify-center rounded-xl bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 text-[#A78BFA]"
              aria-label="New chat"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {loadingConvo ? (
            <div className="text-center text-sm text-[var(--nx-text-secondary)] py-10">
              Loading chat history...
            </div>
          ) : messages.length === 0 ? (
            <div className="max-w-xl mx-auto text-center py-8 space-y-5">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#8B5CF6]/15 border border-[#22D3EE]/30 text-[#22D3EE] flex items-center justify-center">
                <Sparkles className="w-7 h-7" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[var(--nx-text-primary)]">
                  Hi {user?.full_name?.split(' ')[0]}, how can NEXORA AI help you today?
                </h2>
                <p className="text-sm text-[var(--nx-text-secondary)] mt-1">
                  Try one of these study prompts or ask your own question below.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                {QUICK_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => handleSend(p)}
                    className="p-3.5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] hover:border-[#22D3EE]/50 hover:bg-[var(--nx-elevated)] text-xs font-medium text-[var(--nx-text-primary)] transition-colors"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-2.5 sm:gap-3 ${
                    isUser ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {!isUser && (
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#22D3EE] text-[#0B1020] flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="w-4 h-4" />
                    </div>
                  )}
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                      isUser
                        ? 'bg-[#8B5CF6] text-white rounded-tr-xs shadow-sm'
                        : 'bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[var(--nx-text-primary)] rounded-tl-xs markdown-body'
                    }`}
                  >
                    {isUser ? (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : msg.content ? (
                      <div className="space-y-2">
                        <ReactMarkdown
                          components={{
                            code({ className, children, ...props }) {
                              const match = /language-(\w+)/.exec(
                                className || ''
                              );
                              const raw = String(children).replace(/\n$/, '');
                              const isBlock = Boolean(match) || raw.includes('\n');
                              if (isBlock) {
                                return (
                                  <CodeBlock
                                    code={raw}
                                    language={match?.[1] || 'code'}
                                  />
                                );
                              }
                              return (
                                <code className={className} {...props}>
                                  {children}
                                </code>
                              );
                            },
                            pre({ children }) {
                              return <>{children}</>;
                            },
                          }}
                        >
                          {msg.content}
                        </ReactMarkdown>
                        {msg.failedPrompt && (
                          <button
                            type="button"
                            onClick={() => handleSend(msg.failedPrompt!)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-[#F43F5E] text-xs font-semibold hover:bg-rose-500/25"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Retry Prompt
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[#22D3EE]">
                        <span className="loading loading-dots loading-xs" />{' '}
                        Thinking...
                      </span>
                    )}
                  </div>
                  {isUser && (
                    <div className="w-8 h-8 rounded-xl bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[var(--nx-text-primary)] flex items-center justify-center shrink-0 mt-0.5">
                      <User className="w-4 h-4" />
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        <div className="p-3 sm:p-4 border-t border-[var(--nx-border)] bg-[var(--nx-card)] shrink-0">
          <div className="flex items-end gap-2">
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask NEXORA AI an academic question, request MCQs, or debug code..."
              className="flex-1 min-w-0 px-3.5 py-2.5 nx-input text-sm resize-none max-h-32"
            />
            <button
              type="button"
              disabled={!input.trim() || sending}
              onClick={() => handleSend()}
              className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] text-white disabled:opacity-50 transition-colors shrink-0"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
