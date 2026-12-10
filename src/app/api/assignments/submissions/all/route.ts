import { NextRequest } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const user = requireRole(req, 'teacher');
    const { searchParams } = req.nextUrl;
    const submissions = await assignmentService.getAllTeacherSubmissions(
      user.id,
      {
        course_id: searchParams.get('course_id') || undefined,
        assignment_id: searchParams.get('assignment_id') || undefined,
        status: searchParams.get('status') || undefined,
      }
    );
    return successResponse(
      'All submissions retrieved successfully',
      submissions
    );
  } catch (err) {
    return handleApiError(err);
  }
}
