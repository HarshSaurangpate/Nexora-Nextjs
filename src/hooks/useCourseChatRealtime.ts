'use client';

import { useState, useEffect, useRef } from 'react';
import { ChatConnectionStatus } from '@/components/chat/ChatHeader';
import { ChatRealtimeEvent } from '@/types';

interface UseCourseChatRealtimeOptions {
  courseId: number | null;
  getLatestMessageId: () => number;
  onEvent: (event: ChatRealtimeEvent) => void;
  onReconnectSync: (afterId: number) => void;
}

export function useCourseChatRealtime({
  courseId,
  getLatestMessageId,
  onEvent,
  onReconnectSync,
}: UseCourseChatRealtimeOptions) {
  const [status, setStatus] = useState<ChatConnectionStatus>('connecting');
  const [isOffline, setIsOffline] = useState(false);

  const onEventRef = useRef(onEvent);
  const onSyncRef = useRef(onReconnectSync);
  const getLatestIdRef = useRef(getLatestMessageId);

  useEffect(() => {
    onEventRef.current = onEvent;
    onSyncRef.current = onReconnectSync;
    getLatestIdRef.current = getLatestMessageId;
  }, [onEvent, onReconnectSync, getLatestMessageId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    queueMicrotask(() => setIsOffline(!window.navigator.onLine));
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => {
      setIsOffline(true);
      setStatus('offline');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!courseId || isOffline) {
      if (isOffline) {
        queueMicrotask(() => setStatus('offline'));
      }
      return;
    }

    let cancelled = false;
    let source: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attemptCount = 0;

    const connect = () => {
      if (cancelled) return;
      setStatus(attemptCount > 0 ? 'reconnecting' : 'connecting');

      const afterId = getLatestIdRef.current();
      const url = `/api/chat/rooms/${courseId}/stream${
        afterId > 0 ? `?afterId=${afterId}` : ''
      }`;
      source = new EventSource(url, { withCredentials: true });

      source.onopen = () => {
        if (cancelled) return;
        const wasReconnect = attemptCount > 0;
        attemptCount = 0;
        setStatus('live');
        if (wasReconnect) {
          onSyncRef.current(getLatestIdRef.current());
        }
      };

      source.onmessage = (evt) => {
        if (cancelled || !evt.data) return;
        try {
          const parsed = JSON.parse(evt.data) as ChatRealtimeEvent;
          if (parsed.type === 'connected') {
            setStatus('live');
          }
          onEventRef.current(parsed);
        } catch {
          // ignore malformed event frames
        }
      };

      source.onerror = () => {
        if (cancelled) return;
        source?.close();
        source = null;
        if (!window.navigator.onLine) {
          setStatus('offline');
          return;
        }
        setStatus('reconnecting');
        attemptCount += 1;
        const delayMs = Math.min(15000, 2000 * Math.pow(2, Math.min(attemptCount - 1, 3)));
        retryTimer = setTimeout(connect, delayMs);
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      source?.close();
    };
  }, [courseId, isOffline]);

  return { connectionStatus: status, isOffline };
}
