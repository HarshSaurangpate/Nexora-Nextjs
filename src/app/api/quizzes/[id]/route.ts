import { NextRequest } from 'next/server';
import { quizService } from '@/features/quizzes/quiz.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest, requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { updateQuizSchema } from '@/lib/validations/quiz';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = authenticateRequest(req);
    const { id } = await context.params;
    const quiz = await quizService.getQuizById(
      parsePositiveIntId(id, 'quiz ID'),
      user
    );
    return successResponse('Quiz retrieved successfully', quiz);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { id } = await context.params;
    const parsed = await parseJsonBody(req, updateQuizSchema);
    const quiz = await quizService.updateQuiz(
      parsePositiveIntId(id, 'quiz ID'),
      parsed,
      user.id
    );
    return successResponse('Quiz updated successfully', quiz);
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
    await quizService.deleteQuiz(parsePositiveIntId(id, 'quiz ID'), user.id);
    return successResponse('Quiz deleted successfully');
  } catch (err) {
    return handleApiError(err);
  }
}
