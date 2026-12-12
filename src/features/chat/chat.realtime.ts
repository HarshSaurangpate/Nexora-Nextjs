import { EventEmitter } from 'node:events';
import { ChatRealtimeEvent } from '@/types';

declare global {
  var __edusphereChatBus: EventEmitter | undefined;
}

function getChatBus(): EventEmitter {
  if (!globalThis.__edusphereChatBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(500);
    globalThis.__edusphereChatBus = emitter;
  }
  return globalThis.__edusphereChatBus;
}

function roomChannel(courseId: number): string {
  return `chat:course:${courseId}`;
}

export function publishCourseChatEvent(
  courseId: number,
  event: ChatRealtimeEvent
): void {
  getChatBus().emit(roomChannel(courseId), event);
}

export function subscribeCourseChatEvents(
  courseId: number,
  listener: (event: ChatRealtimeEvent) => void
): () => void {
  const bus = getChatBus();
  const channel = roomChannel(courseId);
  bus.on(channel, listener);
  return () => {
    bus.off(channel, listener);
  };
}
