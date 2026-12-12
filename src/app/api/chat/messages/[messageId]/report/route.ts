import { NextRequest } from 'next/server';
import { chatService } from '@/features/chat/chat.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { reportMessageSchema } from '@/lib/validations/chat';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ messageId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const { user } = authenticateRequest(req);
    const { messageId } = await context.params;

    enforceRateLimit({
      namespace: 'chat-report',
      key: `user:${user.id}`,
      windowMs: 10 * 60 * 1000,
      max: 20,
      message: 'Too many reports submitted. Please wait a moment.',
    });

    const body = await parseJsonBody(req, reportMessageSchema);
    const created = await chatService.reportMessage(
      parsePositiveIntId(messageId, 'message ID'),
      user,
      body
    );
    return successResponse('Message reported to course instructor', created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
