import { NextRequest } from 'next/server';
import { chatPermissions } from '@/features/chat/chat.permissions';
import {
  publishCourseChatEvent,
  subscribeCourseChatEvents,
} from '@/features/chat/chat.realtime';
import { chatRepository } from '@/features/chat/chat.repository';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { authenticateRequest } from '@/lib/auth/session';
import { ChatRealtimeEvent } from '@/types';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ courseId: string }> }
) {
  try {
    const { user } = authenticateRequest(req);
    const { courseId } = await context.params;
    const parsedCourseId = parsePositiveIntId(courseId, 'course ID');

    await chatPermissions.verifyCourseAccess(parsedCourseId, user);
    const room = await chatRepository.getOrCreateRoom(parsedCourseId);
    const onlineCount = await chatRepository.touchPresence(room.id, user.id);

    const rawAfterId = req.nextUrl.searchParams.get('afterId');
    let lastKnownId = rawAfterId ? Number(rawAfterId) || 0 : 0;

    const encoder = new TextEncoder();
    let cleanup = () => {};

    const stream = new ReadableStream({
      async start(controller) {
        let closed = false;
        const safeSend = (event: ChatRealtimeEvent) => {
          if (closed) return;
          try {
            if (event.type === 'message:created' && event.message.id > lastKnownId) {
              lastKnownId = event.message.id;
            }
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
            );
          } catch {
            cleanup();
          }
        };

        const sendKeepAlive = () => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(': keepalive\n\n'));
          } catch {
            cleanup();
          }
        };

        const unsubscribe = subscribeCourseChatEvents(parsedCourseId, safeSend);

        const pollIntervalMs = process.env.VERCEL ? 12000 : 20000;
        let lastPresenceAt = Date.now();
        const heartbeatTimer = setInterval(async () => {
          sendKeepAlive();
          if (closed) return;
          try {
            const now = Date.now();
            if (now - lastPresenceAt >= 30_000) {
              lastPresenceAt = now;
              const count = await chatRepository.touchPresence(room.id, user.id);
              safeSend({
                type: 'presence:update',
                courseId: parsedCourseId,
                onlineCount: count,
              });
            }
            if (lastKnownId > 0) {
              const delta = await chatRepository.getRoomMessages(
                room.id,
                user.id,
                { afterId: lastKnownId, limit: 30 }
              );
              for (const msg of delta.messages) {
                safeSend({ type: 'message:created', message: msg });
              }
            }
          } catch {
            // ignore transient heartbeat failure
          }
        }, pollIntervalMs);

        cleanup = () => {
          if (closed) return;
          closed = true;
          clearInterval(heartbeatTimer);
          unsubscribe();
          req.signal.removeEventListener('abort', cleanup);
          try {
            controller.close();
          } catch {
            // already closed
          }
        };

        req.signal.addEventListener('abort', cleanup);

        safeSend({
          type: 'connected',
          courseId: parsedCourseId,
          roomId: room.id,
          timestamp: new Date().toISOString(),
        });

        publishCourseChatEvent(parsedCourseId, {
          type: 'presence:update',
          courseId: parsedCourseId,
          onlineCount,
        });

        // Immediately catch up any missed messages since lastKnownId
        if (lastKnownId > 0) {
          try {
            const missed = await chatRepository.getRoomMessages(
              room.id,
              user.id,
              { afterId: lastKnownId, limit: 50 }
            );
            for (const msg of missed.messages) {
              safeSend({ type: 'message:created', message: msg });
            }
          } catch {
            // ignore initial catchup error
          }
        }
      },
      cancel() {
        cleanup();
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
