import { NextRequest } from 'next/server';
import { aiService } from '@/features/ai/ai.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = authenticateRequest(req);
    const { id } = await context.params;
    const conversation = await aiService.getConversation(
      parsePositiveIntId(id, 'conversation ID'),
      user.id
    );
    return successResponse('Conversation retrieved', conversation);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const { user } = authenticateRequest(req);
    const { id } = await context.params;
    await aiService.deleteConversation(
      parsePositiveIntId(id, 'conversation ID'),
      user.id
    );
    return successResponse('Conversation deleted');
  } catch (err) {
    return handleApiError(err);
  }
}
