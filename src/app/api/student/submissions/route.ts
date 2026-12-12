import { NextRequest } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const user = requireRole(req, 'student');
    const sp = req.nextUrl.searchParams;
    const submissions = await assignmentService.getStudentSubmissions(user.id, {
      course_id: sp.get('course_id') || undefined,
      module_id: sp.get('module_id') || undefined,
      status: sp.get('status') || undefined,
    });
    return successResponse('Student submissions retrieved', submissions);
  } catch (err) {
    return handleApiError(err);
  }
}
