import { NextRequest } from 'next/server';
import { attendanceService } from '@/features/attendance/attendance.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireAuthenticatedUser, requireTeacher } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { markAttendanceSchema } from '@/lib/validations/other';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser(req);
    const { searchParams } = req.nextUrl;
    const attendance = await attendanceService.getAttendance(
      {
        course_id: searchParams.get('course_id'),
        date: searchParams.get('date'),
      },
      user
    );
    return successResponse('Attendance retrieved successfully', attendance);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    verifyCsrfOrigin(req);
    const user = await requireTeacher(req);
    const { course_id, date, records } = await parseJsonBody(
      req,
      markAttendanceSchema
    );
    const attendance = await attendanceService.markAttendance(
      course_id,
      date,
      records,
      user.id
    );
    return successResponse('Attendance marked successfully', attendance);
  } catch (err) {
    return handleApiError(err);
  }
}
