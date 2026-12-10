import { NextRequest } from 'next/server';
import { quizService } from '@/features/quizzes/quiz.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { updateQuestionSchema } from '@/lib/validations/quiz';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { id } = await context.params;
    const parsed = await parseJsonBody(req, updateQuestionSchema);
    const question = await quizService.updateQuestion(
      parsePositiveIntId(id, 'question ID'),
      parsed,
      user.id
    );
    return successResponse('Question updated successfully', question);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { id } = await context.params;
    await quizService.deleteQuestion(
      parsePositiveIntId(id, 'question ID'),
      user.id
    );
    return successResponse('Question deleted successfully');
  } catch (err) {
    return handleApiError(err);
  }
}
