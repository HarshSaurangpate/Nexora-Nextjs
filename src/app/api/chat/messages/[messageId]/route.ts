import { NextRequest } from 'next/server';
import { chatService } from '@/features/chat/chat.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { editMessageSchema } from '@/lib/validations/chat';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ messageId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const { user } = authenticateRequest(req);
    const { messageId } = await context.params;
    const body = await parseJsonBody(req, editMessageSchema);

    const updated = await chatService.editMessage(
      parsePositiveIntId(messageId, 'message ID'),
      user,
      body
    );
    return successResponse('Message updated successfully', updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ messageId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const { user } = authenticateRequest(req);
    const { messageId } = await context.params;

    const deleted = await chatService.deleteMessage(
      parsePositiveIntId(messageId, 'message ID'),
      user
    );
    return successResponse('Message deleted successfully', deleted);
  } catch (err) {
    return handleApiError(err);
  }
}
