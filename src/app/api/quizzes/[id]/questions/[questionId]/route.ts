import { NextRequest } from 'next/server';
import { quizService } from '@/features/quizzes/quiz.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string; questionId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { id, questionId } = await context.params;
    await quizService.removeQuestionFromQuiz(
      parsePositiveIntId(id, 'quiz ID'),
      parsePositiveIntId(questionId, 'question ID'),
      user.id
    );
    return successResponse('Question removed from quiz');
  } catch (err) {
    return handleApiError(err);
  }
}
