import { NextRequest } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const user = requireRole(req, 'teacher');
    const submissions = await assignmentService.getTeacherPendingSubmissions(
      user.id
    );
    return successResponse(
      'Pending submissions retrieved successfully',
      submissions
    );
  } catch (err) {
    return handleApiError(err);
  }
}
