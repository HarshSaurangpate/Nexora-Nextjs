import { NextRequest } from 'next/server';
import { questionBankService } from '@/features/question-bank/question-bank.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ attemptId: string }> }
) {
  try {
    const user = requireRole(req, 'student');
    const { attemptId } = await context.params;
    const data = await questionBankService.getActiveQuizAttempt(
      parsePositiveIntId(attemptId, 'attempt ID'),
      user.id
    );
    return successResponse('Quiz attempt loaded', data);
  } catch (err) {
    return handleApiError(err);
  }
}
