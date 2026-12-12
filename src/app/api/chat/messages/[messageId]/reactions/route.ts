import { NextRequest } from 'next/server';
import { chatService } from '@/features/chat/chat.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { reactionSchema } from '@/lib/validations/chat';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ messageId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const { user } = authenticateRequest(req);
    const { messageId } = await context.params;
    const body = await parseJsonBody(req, reactionSchema);

    const updated = await chatService.addReaction(
      parsePositiveIntId(messageId, 'message ID'),
      user,
      body.emoji
    );
    return successResponse('Reaction added', updated);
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
    const emoji = req.nextUrl.searchParams.get('emoji') || undefined;

    const updated = await chatService.removeReaction(
      parsePositiveIntId(messageId, 'message ID'),
      user,
      emoji
    );
    return successResponse('Reaction removed', updated);
  } catch (err) {
    return handleApiError(err);
  }
}
