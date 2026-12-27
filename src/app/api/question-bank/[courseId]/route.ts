import { NextRequest } from 'next/server';
import { questionBankService } from '@/features/question-bank/question-bank.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { observeApiRoute } from '@/lib/observability/perf';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ courseId: string }> }
) {
  return observeApiRoute(req, '/api/question-bank/[courseId]', async () => {
    try {
      const user = requireRole(req, 'student');
      const { courseId } = await context.params;
      const parsedCourseId = parsePositiveIntId(courseId, 'course ID');

      const sp = req.nextUrl.searchParams;
      const rawModuleId = sp.get('moduleId');
      const moduleId = rawModuleId
        ? parsePositiveIntId(rawModuleId, 'subject ID')
        : undefined;
      const rawFilter = sp.get('filter');
      const filter =
        rawFilter === 'my' || rawFilter === 'others' ? rawFilter : 'all';
      const topic = sp.get('topic') || undefined;
      const search = sp.get('search') || undefined;
      const page = sp.get('page') ? Number(sp.get('page')) : 1;
      const limit = sp.get('limit') ? Number(sp.get('limit')) : 12;

      const result = await questionBankService.getCourseQuestionBank(
        parsedCourseId,
        user.id,
        { moduleId, filter, topic, search, page, limit }
      );

      return successResponse('Question bank retrieved successfully', result);
    } catch (err) {
      return handleApiError(err);
    }
  });
}
