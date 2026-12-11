import { NextRequest } from 'next/server';
import { questionBankService } from '@/features/question-bank/question-bank.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { startQbQuizSchema } from '@/lib/validations/question-bank';

export async function POST(req: NextRequest) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'student');
    const body = await parseJsonBody(req, startQbQuizSchema);

    const started = await questionBankService.startGeneratedQuiz(user.id, body);
    return successResponse('Quiz started successfully', started, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
