import { NextRequest } from 'next/server';
import { attendanceService } from '@/features/attendance/attendance.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { updateAttendanceSchema } from '@/lib/validations/other';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { id } = await context.params;
    const { status } = await parseJsonBody(req, updateAttendanceSchema);
    const record = await attendanceService.updateAttendance(
      parsePositiveIntId(id, 'attendance ID'),
      status,
      user.id
    );
    return successResponse('Attendance updated successfully', record);
  } catch (err) {
    return handleApiError(err);
  }
}
