import { NextRequest } from 'next/server';
import { questionBankService } from '@/features/question-bank/question-bank.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { checkPracticeAnswerSchema } from '@/lib/validations/question-bank';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ attemptId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'student');
    const { attemptId } = await context.params;
    const body = await parseJsonBody(req, checkPracticeAnswerSchema);

    const feedback = await questionBankService.checkPracticeAnswer(
      parsePositiveIntId(attemptId, 'attempt ID'),
      user.id,
      body.questionId,
      body.selectedOption
    );
    return successResponse('Answer checked', feedback);
  } catch (err) {
    return handleApiError(err);
  }
}
