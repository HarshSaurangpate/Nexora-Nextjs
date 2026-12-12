import { NextRequest } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest } from '@/lib/auth/session';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = authenticateRequest(req);
    const { id } = await context.params;
    const courseId = parsePositiveIntId(id, 'course ID');
    const data = await assignmentService.getCourseSubjects(courseId, user);
    return successResponse('Course subjects retrieved', data);
  } catch (err) {
    return handleApiError(err);
  }
}
