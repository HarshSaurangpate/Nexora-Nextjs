import { NextRequest } from 'next/server';
import { quizService } from '@/features/quizzes/quiz.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ courseId: string }> }
) {
  try {
    const user = requireRole(req, 'teacher');
    const { courseId } = await context.params;
    const questions = await quizService.getQuestionsByCourse(
      parsePositiveIntId(courseId, 'course ID'),
      user.id
    );
    return successResponse('Questions retrieved successfully', questions);
  } catch (err) {
    return handleApiError(err);
  }
}
