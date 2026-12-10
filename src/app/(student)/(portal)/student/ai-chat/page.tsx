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

  return (
    <div className="h-[calc(100vh-11rem)] min-h-[520px] bg-white rounded-2xl border border-slate-200/80 overflow-hidden flex flex-col md:flex-row">
      {/* Left Conversations Sidebar */}
      <div className="w-full md:w-72 border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50/70 flex flex-col max-h-56 md:max-h-none">
        <div className="p-3.5 border-b border-slate-200/80">
          <button
            type="button"
            onClick={handleNewChat}
            className="w-full py-2.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors"
          >
            <Plus className="w-4 h-4" />
            New Chat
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
                className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl cursor-pointer text-sm transition-colors ${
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
                  className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-400 hover:text-red-600 transition-opacity"
                  title="Delete conversation"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2.5 bg-white">
          <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-slate-900">
              EduSphere AI Assistant
            </h1>
            <p className="text-[11px] text-slate-500">
              Ask academic questions, generate notes, practice MCQs, or debug
              code
            </p>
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

        <div className="p-4 border-t border-slate-200 bg-white">
          <div className="flex items-end gap-2.5">
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask an academic question, request MCQs, or paste a topic..."
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 max-h-32"
            />
            <button
              type="button"
              disabled={!input.trim() || sending}
              onClick={() => handleSend()}
              className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 transition-colors shrink-0"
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
