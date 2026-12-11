import { NextRequest } from 'next/server';
import { questionBankService } from '@/features/question-bank/question-bank.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const user = requireRole(req, 'student');
    const rawCourseId = req.nextUrl.searchParams.get('courseId');
    const courseId = rawCourseId
      ? parsePositiveIntId(rawCourseId, 'course ID')
      : undefined;

    const attempts = await questionBankService.getStudentQuizAttempts(
      user.id,
      courseId
    );
    return successResponse('Quiz attempts retrieved successfully', attempts);
  } catch (err) {
    return handleApiError(err);
  }
}
