import { NextRequest } from 'next/server';
import { adminTeachersService } from '@/features/admin/admin-teachers.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireAdmin } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { adminTeacherActionSchema } from '@/lib/validations/auth';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ teacherId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const admin = await requireAdmin(req);
    const { teacherId } = await context.params;
    const raw = await req.json().catch(() => ({}));
    const { reason } = adminTeacherActionSchema.parse(raw);

    const updated = await adminTeachersService.suspendTeacher(
      parsePositiveIntId(teacherId, 'teacher ID'),
      admin.id,
      reason
    );
    return successResponse('Teacher account suspended and sessions revoked', updated);
  } catch (err) {
    return handleApiError(err);
  }
}
