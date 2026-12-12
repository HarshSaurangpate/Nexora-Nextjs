import { NextRequest } from 'next/server';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { handleStudentSubmissionRequest } from '@/lib/validations/assignment-request';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ assignmentId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'student');
    const { assignmentId } = await context.params;
    const id = parsePositiveIntId(assignmentId, 'assignment ID');

    const submission = await handleStudentSubmissionRequest(req, id, user);
    return successResponse(
      'Assignment submitted successfully',
      submission,
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
