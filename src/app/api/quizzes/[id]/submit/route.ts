import { NextRequest } from 'next/server';
import { quizService } from '@/features/quizzes/quiz.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { submitQuizSchema } from '@/lib/validations/quiz';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'student');
    const { id } = await context.params;
    const { answers } = await parseJsonBody(req, submitQuizSchema);
    const result = await quizService.submitQuiz(
      parsePositiveIntId(id, 'quiz ID'),
      user.id,
      answers
    );
    return successResponse('Quiz submitted successfully', result);
  } catch (err) {
    return handleApiError(err);
  }
}
