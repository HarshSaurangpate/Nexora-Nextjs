import { NextRequest } from 'next/server';
import { courseService } from '@/features/courses/course.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'student');
    const { id } = await context.params;
    const course = await courseService.enrollInCourse(
      parsePositiveIntId(id, 'course ID'),
      user.id
    );
    return successResponse('Enrolled successfully', course);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'student');
    const { id } = await context.params;
    await courseService.unenrollFromCourse(
      parsePositiveIntId(id, 'course ID'),
      user.id
    );
    return successResponse('Unenrolled successfully');
  } catch (err) {
    return handleApiError(err);
  }
}
