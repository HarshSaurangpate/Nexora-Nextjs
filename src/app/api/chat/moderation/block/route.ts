import { NextRequest } from 'next/server';
import { chatService } from '@/features/chat/chat.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { blockStudentSchema } from '@/lib/validations/chat';

export async function POST(req: NextRequest) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const body = await parseJsonBody(req, blockStudentSchema);

    const record = await chatService.blockStudent(user, body);
    return successResponse(
      'Student blocked from this course chat',
      record,
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
