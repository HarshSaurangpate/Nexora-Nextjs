import { NextRequest } from 'next/server';
import { courseService } from '@/features/courses/course.service';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const user = requireRole(req, 'student');
    const courses = await courseService.getStudentCourses(user.id);
    return successResponse('Enrolled courses retrieved', courses);
  } catch (err) {
    return handleApiError(err);
  }
}
