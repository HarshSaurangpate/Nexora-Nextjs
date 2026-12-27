import { NextRequest } from 'next/server';
import { courseService } from '@/features/courses/course.service';
import { AppError, handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest } from '@/lib/auth/session';
import { observeApiRoute } from '@/lib/observability/perf';
import { verifyCsrfOrigin } from '@/lib/security/csrf';

export async function GET(req: NextRequest) {
  return observeApiRoute(req, '/api/courses', async () => {
    try {
      const { user } = authenticateRequest(req);
      const courses = await courseService.getAllCourses(user);
      const res = successResponse('Courses retrieved successfully', courses);
      res.headers.set('Cache-Control', 'private, max-age=30, stale-while-revalidate=60');
      res.headers.set('Vary', 'Cookie, Authorization');
      return res;
    } catch (err) {
      return handleApiError(err);
    }
  });
}

export async function POST(req: NextRequest) {
  try {
    verifyCsrfOrigin(req);
    authenticateRequest(req);
    throw new AppError(
      'Course creation is disabled for teachers and students. Please contact an administrator to assign or create courses.',
      403
    );
  } catch (err) {
    return handleApiError(err);
  }
}
