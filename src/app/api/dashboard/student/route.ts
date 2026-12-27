import { NextRequest } from 'next/server';
import { dashboardService } from '@/features/dashboard/dashboard.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { observeApiRoute } from '@/lib/observability/perf';

export async function GET(req: NextRequest) {
  return observeApiRoute(req, '/api/dashboard/student', async () => {
    try {
      const user = requireRole(req, 'student');
      const courseIdParam =
        req.nextUrl.searchParams.get('courseId') ??
        req.nextUrl.searchParams.get('course_id');
      const courseId = courseIdParam
        ? parsePositiveIntId(courseIdParam, 'course ID')
        : undefined;
      const data = await dashboardService.getStudentDashboard(user.id, courseId);
      return successResponse('Student dashboard data', data);
    } catch (err) {
      return handleApiError(err);
    }
  });
}
