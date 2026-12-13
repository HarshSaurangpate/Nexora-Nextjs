import { NextRequest } from 'next/server';
import { adminTeachersService } from '@/features/admin/admin-teachers.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireAdmin } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { adminAssignCoursesSchema } from '@/lib/validations/auth';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ teacherId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const admin = await requireAdmin(req);
    const { teacherId } = await context.params;
    const { course_ids } = await parseJsonBody(req, adminAssignCoursesSchema);

    const updated = await adminTeachersService.assignCourses(
      parsePositiveIntId(teacherId, 'teacher ID'),
      course_ids,
      admin.id
    );
    return successResponse('Teacher course assignments updated', updated);
  } catch (err) {
    return handleApiError(err);
  }
}
