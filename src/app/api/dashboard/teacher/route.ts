import { NextRequest } from 'next/server';
import { dashboardService } from '@/features/dashboard/dashboard.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireTeacher } from '@/lib/auth/session';
import { observeApiRoute } from '@/lib/observability/perf';

export async function GET(req: NextRequest) {
  return observeApiRoute(req, '/api/dashboard/teacher', async () => {
    try {
      const user = await requireTeacher(req);
      const courseIdParam =
        req.nextUrl.searchParams.get('courseId') ??
        req.nextUrl.searchParams.get('course_id');

      const courseId = courseIdParam
        ? parsePositiveIntId(courseIdParam, 'course ID')
        : undefined;

      const data = await dashboardService.getTeacherDashboard(user.id, courseId);
      return successResponse('Teacher dashboard data', data);
    } catch (err) {
      return handleApiError(err);
    }
  });
}
