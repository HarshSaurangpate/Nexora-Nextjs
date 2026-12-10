import { NextRequest } from 'next/server';
import { quizService } from '@/features/quizzes/quiz.service';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const user = requireRole(req, 'teacher');
    const { searchParams } = req.nextUrl;
    const questions = await quizService.getQuestions(user, {
      course_id: searchParams.get('course_id') || undefined,
      difficulty: searchParams.get('difficulty') || undefined,
      topic: searchParams.get('topic') || undefined,
    });
    return successResponse('Questions retrieved successfully', questions);
  } catch (err) {
    return handleApiError(err);
  }
}
