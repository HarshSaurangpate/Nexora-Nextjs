import { NextRequest } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireTeacher } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ assignmentId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = await requireTeacher(req);
    const { assignmentId } = await context.params;
    const updated = await assignmentService.publishAssignment(
      parsePositiveIntId(assignmentId, 'assignment ID'),
      user.id
    );
    return successResponse('Assignment published successfully', updated);
  } catch (err) {
    return handleApiError(err);
  }
}
