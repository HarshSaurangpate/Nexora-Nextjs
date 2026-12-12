import { NextRequest } from 'next/server';
import { courseRepository } from '@/features/courses/course.repository';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const user = requireRole(req, 'teacher');
    const courses = await courseRepository.findAll(user.id);
    return successResponse('Assigned teacher courses retrieved successfully', courses);
  } catch (err) {
    return handleApiError(err);
  }
}
