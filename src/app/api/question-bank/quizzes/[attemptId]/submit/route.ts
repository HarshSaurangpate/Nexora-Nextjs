import { NextRequest } from 'next/server';
import { questionBankService } from '@/features/question-bank/question-bank.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { submitQbQuizSchema } from '@/lib/validations/question-bank';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ attemptId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'student');
    const { attemptId } = await context.params;
    const body = await parseJsonBody(req, submitQbQuizSchema);

    const result = await questionBankService.submitQuizAttempt(
      parsePositiveIntId(attemptId, 'attempt ID'),
      user.id,
      body
    );
    return successResponse('Quiz submitted successfully', result);
  } catch (err) {
    return handleApiError(err);
  }
}
