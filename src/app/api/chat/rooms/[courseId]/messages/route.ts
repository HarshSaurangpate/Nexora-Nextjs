import { NextRequest } from 'next/server';
import { chatService } from '@/features/chat/chat.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { sendMessageSchema } from '@/lib/validations/chat';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ courseId: string }> }
) {
  try {
    const { user } = authenticateRequest(req);
    const { courseId } = await context.params;
    const sp = req.nextUrl.searchParams;
    const beforeId = sp.get('beforeId')
      ? parsePositiveIntId(sp.get('beforeId')!, 'beforeId')
      : undefined;
    const afterId = sp.get('afterId')
      ? parsePositiveIntId(sp.get('afterId')!, 'afterId')
      : undefined;
    const limit = sp.get('limit') ? Number(sp.get('limit')) : 40;

    const data = await chatService.getRoomMessages(
      parsePositiveIntId(courseId, 'course ID'),
      user,
      { limit, beforeId, afterId }
    );
    return successResponse('Messages retrieved successfully', data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ courseId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const { user } = authenticateRequest(req);
    const { courseId } = await context.params;
    const parsedCourseId = parsePositiveIntId(courseId, 'course ID');

    enforceRateLimit({
      namespace: 'chat-send',
      key: `user:${user.id}:course:${parsedCourseId}`,
      windowMs: 60 * 1000,
      max: 30,
      message: 'You are sending messages too quickly. Please wait a few seconds.',
    });

    const body = await parseJsonBody(req, sendMessageSchema);
    const message = await chatService.sendMessage(parsedCourseId, user, body);

    return successResponse('Message sent successfully', message, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
