import { NextRequest } from 'next/server';
import { aiService } from '@/features/ai/ai.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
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
    const result = await aiService.chat(user.id, conversation_id, message);
    return successResponse('Response generated', result);
  } catch (err) {
    return handleApiError(err);
  }
}
