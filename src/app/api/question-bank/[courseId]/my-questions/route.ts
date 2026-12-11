import { NextRequest } from 'next/server';
import { questionBankService } from '@/features/question-bank/question-bank.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ courseId: string }> }
) {
  try {
    const user = requireRole(req, 'student');
    const { courseId } = await context.params;
    const parsedCourseId = parsePositiveIntId(courseId, 'course ID');

    const sp = req.nextUrl.searchParams;
    const page = sp.get('page') ? Number(sp.get('page')) : 1;
    const limit = sp.get('limit') ? Number(sp.get('limit')) : 12;

    const result = await questionBankService.getCourseQuestionBank(
      parsedCourseId,
      user.id,
      {
        filter: 'my',
        topic: sp.get('topic') || undefined,
        search: sp.get('search') || undefined,
        page,
        limit,
      }
    );

    return successResponse('My uploaded questions retrieved', result);
  } catch (err) {
    return handleApiError(err);
  }
}
