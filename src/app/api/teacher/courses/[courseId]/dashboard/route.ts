import { NextRequest } from 'next/server';
import { dashboardService } from '@/features/dashboard/dashboard.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireTeacher } from '@/lib/auth/session';
import { observeApiRoute } from '@/lib/observability/perf';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ courseId: string }> }
) {
  return observeApiRoute(req, '/api/teacher/courses/[courseId]/dashboard', async () => {
    try {
      const user = await requireTeacher(req);
      const { courseId } = await context.params;
      const parsedCourseId = parsePositiveIntId(courseId, 'course ID');
      const data = await dashboardService.getTeacherCourseDashboard(
        user.id,
        parsedCourseId
      );
      return successResponse('Course-specific teacher dashboard data', data);
    } catch (err) {
      return handleApiError(err);
    }
  });
}
