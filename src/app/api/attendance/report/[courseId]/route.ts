import { NextRequest } from 'next/server';
import { attendanceService } from '@/features/attendance/attendance.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ courseId: string }> }
) {
  try {
    const user = requireRole(req, 'teacher');
    const { courseId } = await context.params;
    const report = await attendanceService.getCourseReport(
      parsePositiveIntId(courseId, 'course ID'),
      user.id
    );
    return successResponse('Attendance report retrieved', report);
  } catch (err) {
    return handleApiError(err);
  }
}
