import { NextRequest } from 'next/server';
import { quizService } from '@/features/quizzes/quiz.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { addQuestionsToQuizSchema } from '@/lib/validations/quiz';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { id } = await context.params;
    const { question_ids, marks } = await parseJsonBody(
      req,
      addQuestionsToQuizSchema
    );
    const questions = await quizService.addQuestionsToQuiz(
      parsePositiveIntId(id, 'quiz ID'),
      question_ids,
      user.id,
      marks || 1
    );
    return successResponse('Questions added to quiz', questions);
  } catch (err) {
    return handleApiError(err);
  }
}
