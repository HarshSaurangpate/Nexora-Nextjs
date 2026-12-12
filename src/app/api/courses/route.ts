import { NextRequest } from 'next/server';
import { courseService } from '@/features/courses/course.service';
import { AppError, handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';

export async function GET(req: NextRequest) {
  try {
    const { user } = authenticateRequest(req);
    const courses = await courseService.getAllCourses(user);
    return successResponse('Courses retrieved successfully', courses);
  } catch (err) {
    return handleApiError(err);
  }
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
