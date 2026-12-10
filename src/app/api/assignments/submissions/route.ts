import { NextRequest } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const user = requireRole(req, 'student');
    const submissions = await assignmentService.getStudentSubmissions(user.id);
    return successResponse('Submissions retrieved successfully', submissions);
  } catch (err) {
    return handleApiError(err);
  }
}
