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
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import {
  apiClient,
  extractErrorMessage,
  streamAiChat,
} from '@/lib/api/client';
import { AIConversation } from '@/types';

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
      <div className="p-3.5 border-b border-slate-200/80 flex items-center gap-2">
        <button
          type="button"
          onClick={handleNewChat}
          className="flex-1 min-h-11 px-3 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors"
        >
          <Plus className="w-4 h-4" />
          New Chat
        </button>
        <button
          type="button"
          onClick={() => setHistoryOpen(false)}
          className="md:hidden min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/70"
          aria-label="Close history"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {conversations.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-6 px-3">
            Your previous AI study sessions will appear here.
          </p>
        ) : (
          conversations.map((c) => (
            <div
              key={c.id}
              onClick={() => selectConversation(c.id)}
              className={`group flex items-center justify-between gap-2 px-3 min-h-11 rounded-xl cursor-pointer text-sm transition-colors ${
                activeId === c.id
                  ? 'bg-indigo-50 text-indigo-700 font-medium'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <MessageSquare className="w-4 h-4 shrink-0 opacity-70" />
                <span className="truncate text-xs">{c.title}</span>
              </div>
              <button
                type="button"
                onClick={(e) => handleDeleteConversation(e, c.id)}
                className="opacity-100 md:opacity-0 md:group-hover:opacity-100 min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-opacity shrink-0"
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
    <div className="h-[calc(100dvh-7.5rem)] md:h-[calc(100dvh-8.5rem)] min-h-[420px] bg-white rounded-2xl border border-slate-200/80 overflow-hidden flex flex-col md:flex-row relative">
      {/* Desktop Left Conversations Sidebar */}
      <div className="hidden md:flex md:w-72 border-r border-slate-200 bg-slate-50/70 flex-col shrink-0">
        {renderSidebarBody()}
      </div>

      {/* Mobile Slide-Over Conversations Drawer */}
      {historyOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setHistoryOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-dvh pt-safe pb-safe bg-slate-50 border-r border-slate-200 flex flex-col shadow-xl">
            {renderSidebarBody()}
          </aside>
        </div>
      )}

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <div className="px-3 sm:px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-semibold text-slate-900 truncate">
                EduSphere AI Assistant
              </h1>
              <p className="text-[11px] text-slate-500 truncate">
                Ask academic questions, generate notes, practice MCQs, or debug code
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 md:hidden shrink-0">
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="min-h-10 px-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
              aria-label="Open chat history"
            >
              <History className="w-4 h-4 text-indigo-600" />
              <span>History</span>
            </button>
            <button
              type="button"
              onClick={handleNewChat}
              className="min-h-10 min-w-10 inline-flex items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
              aria-label="New chat"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {loadingConvo ? (
            <div className="text-center text-sm text-slate-400 py-10">
              Loading chat history...
            </div>
          ) : messages.length === 0 ? (
            <div className="max-w-xl mx-auto text-center py-8 space-y-5">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Sparkles className="w-7 h-7" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Hi {user?.full_name?.split(' ')[0]}, how can I help you study
                  today?
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  Try one of these study prompts or ask your own question below.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                {QUICK_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => handleSend(p)}
                    className="p-3 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 text-xs font-medium text-slate-700 transition-colors"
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
                  className={`flex items-start gap-3 ${
                    isUser ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {!isUser && (
                    <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="w-4 h-4" />
                    </div>
                  )}
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                      isUser
                        ? 'bg-indigo-600 text-white rounded-tr-xs'
                        : 'bg-slate-100 text-slate-800 rounded-tl-xs markdown-body'
                    }`}
                  >
                    {isUser ? (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : msg.content ? (
                      <ReactMarkdown>{msg.content}</ReactMarkdown>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        <span className="loading loading-dots loading-xs" />{' '}
                        Thinking...
                      </span>
                    )}
                  </div>
                  {isUser && (
                    <div className="w-8 h-8 rounded-xl bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                      <User className="w-4 h-4" />
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        <div className="p-3 sm:p-4 border-t border-slate-200 bg-white shrink-0">
          <div className="flex items-end gap-2">
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask an academic question, request MCQs, or paste a topic..."
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 max-h-32"
            />
            <button
              type="button"
              disabled={!input.trim() || sending}
              onClick={() => handleSend()}
              className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 transition-colors shrink-0"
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
