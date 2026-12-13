import { NextRequest } from 'next/server';
import { quizService } from '@/features/quizzes/quiz.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireAuthenticatedUser, requireTeacher } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { createQuizSchema } from '@/lib/validations/quiz';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser(req);
    const quizzes = await quizService.getQuizzes(user);
    return successResponse('Quizzes retrieved successfully', quizzes);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    verifyCsrfOrigin(req);
    const user = await requireTeacher(req);
    const parsed = await parseJsonBody(req, createQuizSchema);
    const quiz = await quizService.createQuiz(parsed, user.id);
    return successResponse('Quiz created successfully', quiz, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
