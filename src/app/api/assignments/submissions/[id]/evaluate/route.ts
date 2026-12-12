import { NextRequest } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { evaluateSubmissionSchema } from '@/lib/validations/assignment';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { id } = await context.params;
    const { marks, feedback } = await parseJsonBody(
      req,
      evaluateSubmissionSchema
    );
    const submission = await assignmentService.evaluateSubmission(
      parsePositiveIntId(id, 'submission ID'),
      marks ?? 0,
      feedback,
      user.id
    );
    return successResponse('Submission evaluated successfully', submission);
  } catch (err) {
    return handleApiError(err);
  }
}
