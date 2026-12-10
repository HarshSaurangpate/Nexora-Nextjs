import { NextRequest } from 'next/server';
import { quizService } from '@/features/quizzes/quiz.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { createQuestionSchema } from '@/lib/validations/quiz';

export async function POST(req: NextRequest) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const parsed = await parseJsonBody(req, createQuestionSchema);
    const question = await quizService.createQuestion(parsed, user.id);
    return successResponse('Question created successfully', question, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
