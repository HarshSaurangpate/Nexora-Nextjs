import { NextRequest } from 'next/server';
import { chatService } from '@/features/chat/chat.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ blockId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { blockId } = await context.params;

    const updated = await chatService.unblockStudent(
      parsePositiveIntId(blockId, 'block ID'),
      user
    );
    return successResponse('Student unblocked from course chat', updated);
  } catch (err) {
    return handleApiError(err);
  }
}
