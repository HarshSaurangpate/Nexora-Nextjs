import { NextRequest } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireTeacher } from '@/lib/auth/session';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ assignmentId: string }> }
) {
  try {
    const user = await requireTeacher(req);
    const { assignmentId } = await context.params;
    const data = await assignmentService.getAssignmentRoster(
      parsePositiveIntId(assignmentId, 'assignment ID'),
      user.id
    );
    return successResponse('Assignment submissions roster retrieved', data);
  } catch (err) {
    return handleApiError(err);
  }
}
