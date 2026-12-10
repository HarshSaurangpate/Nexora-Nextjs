import { NextRequest } from 'next/server';
import { aiService } from '@/features/ai/ai.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody } from '@/lib/api/parse-body';
import { authenticateRequest } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { aiChatSchema } from '@/lib/validations/other';

export async function POST(req: NextRequest) {
  try {
    verifyCsrfOrigin(req);
    const { user } = authenticateRequest(req);

    enforceRateLimit({
      namespace: 'ai-chat',
      key: `user:${user.id}`,
      windowMs: 60 * 1000,
      max: 20,
      message:
        'Too many AI requests. Please wait a moment before sending another message.',
    });

    const { message, conversation_id } = await parseJsonBody(req, aiChatSchema);

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const sendEvent = (payload: Record<string, unknown>) => {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)
          );
        };

        try {
          const result = await aiService.streamChat(
            user.id,
            conversation_id,
            message,
            (chunk) => {
              sendEvent({ type: 'chunk', content: chunk });
            }
          );
          sendEvent({
            type: 'done',
            conversation_id: result.conversation_id,
            message: result.message,
          });
        } catch (err) {
          sendEvent({
            type: 'error',
            message:
              err instanceof Error ? err.message : 'Failed to generate response',
          });
        } finally {
          controller.close();
        }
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
