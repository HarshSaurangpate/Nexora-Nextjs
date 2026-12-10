import { NextRequest } from 'next/server';
import { attendanceService } from '@/features/attendance/attendance.service';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const user = requireRole(req, 'student');
    const stats = await attendanceService.getStudentStats(user.id);
    return successResponse('Attendance statistics retrieved', stats);
  } catch (err) {
    return handleApiError(err);
  }
}
