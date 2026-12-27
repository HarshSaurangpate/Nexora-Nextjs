import { NextRequest } from 'next/server';
import { courseService } from '@/features/courses/course.service';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { observeApiRoute } from '@/lib/observability/perf';

export async function GET(req: NextRequest) {
  return observeApiRoute(req, '/api/courses/enrolled', async () => {
    try {
      const user = requireRole(req, 'student');
      const courses = await courseService.getStudentCourses(user.id);
      const res = successResponse('Enrolled courses retrieved', courses);
      res.headers.set('Cache-Control', 'private, max-age=30, stale-while-revalidate=60');
      res.headers.set('Vary', 'Cookie, Authorization');
      return res;
    } catch (err) {
      return handleApiError(err);
    }
  });
}
