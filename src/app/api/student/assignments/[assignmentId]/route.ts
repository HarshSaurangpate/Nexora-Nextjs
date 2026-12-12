import { NextRequest } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ assignmentId: string }> }
) {
  try {
    const user = requireRole(req, 'student');
    const { assignmentId } = await context.params;
    const assignment = await assignmentService.getAssignmentById(
      parsePositiveIntId(assignmentId, 'assignment ID'),
      user
    );
    return successResponse('Assignment details retrieved', assignment);
  } catch (err) {
    return handleApiError(err);
  }
}
