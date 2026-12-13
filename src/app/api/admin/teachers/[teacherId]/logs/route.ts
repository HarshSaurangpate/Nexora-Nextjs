import { NextRequest } from 'next/server';
import { adminTeachersService } from '@/features/admin/admin-teachers.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireAdmin } from '@/lib/auth/session';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ teacherId: string }> }
) {
  try {
    await requireAdmin(req);
    const { teacherId } = await context.params;
    const logs = await adminTeachersService.getTeacherLogs(
      parsePositiveIntId(teacherId, 'teacher ID')
    );
    return successResponse('Teacher audit logs retrieved', logs);
  } catch (err) {
    return handleApiError(err);
  }
}
