import { NextRequest } from 'next/server';
import { aiService } from '@/features/ai/ai.service';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const { user } = authenticateRequest(req);
    const conversations = await aiService.getConversations(user.id);
    return successResponse('Conversations retrieved', conversations);
  } catch (err) {
    return handleApiError(err);
  }
}
