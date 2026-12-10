import { NextRequest } from 'next/server';
import { courseService } from '@/features/courses/course.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string; studentId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { id, studentId } = await context.params;
    await courseService.removeStudent(
      parsePositiveIntId(id, 'course ID'),
      parsePositiveIntId(studentId, 'student ID'),
      user.id
    );
    return successResponse('Student removed from course');
  } catch (err) {
    return handleApiError(err);
  }
}
