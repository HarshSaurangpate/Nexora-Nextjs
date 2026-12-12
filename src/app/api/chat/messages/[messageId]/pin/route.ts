import { NextRequest } from 'next/server';
import { chatService } from '@/features/chat/chat.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ messageId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { messageId } = await context.params;

    const updated = await chatService.togglePinMessage(
      parsePositiveIntId(messageId, 'message ID'),
      user
    );
    return successResponse(
      updated?.is_pinned ? 'Message pinned' : 'Message unpinned',
      updated
    );
  } catch (err) {
    return handleApiError(err);
  }
}
