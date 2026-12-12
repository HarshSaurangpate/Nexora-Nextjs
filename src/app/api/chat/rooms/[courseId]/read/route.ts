import { NextRequest } from 'next/server';
import { chatService } from '@/features/chat/chat.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { markReadSchema } from '@/lib/validations/chat';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ courseId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const { user } = authenticateRequest(req);
    const { courseId } = await context.params;
    const body = await parseJsonBody(req, markReadSchema).catch(() => ({
      lastReadMessageId: null,
    }));

    const data = await chatService.markRoomRead(
      parsePositiveIntId(courseId, 'course ID'),
      user,
      body.lastReadMessageId ?? null
    );
    return successResponse('Messages marked as read', data);
  } catch (err) {
    return handleApiError(err);
  }
}
