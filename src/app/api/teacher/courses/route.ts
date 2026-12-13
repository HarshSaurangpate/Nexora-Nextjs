import { NextRequest } from 'next/server';
import { courseRepository } from '@/features/courses/course.repository';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { requireTeacher } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const user = await requireTeacher(req);
    const courses = await courseRepository.findAll(user.id);
    return successResponse('Assigned teacher courses retrieved successfully', courses);
  } catch (err) {
    return handleApiError(err);
  }
}
