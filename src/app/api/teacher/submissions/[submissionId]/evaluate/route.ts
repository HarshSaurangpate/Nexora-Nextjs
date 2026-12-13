import { NextRequest } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireTeacher } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { evaluateSubmissionSchema } from '@/lib/validations/assignment';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ submissionId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = await requireTeacher(req);
    const { submissionId } = await context.params;
    const {
      marks,
      feedback,
      evaluation_status,
      incomplete_reason,
      allow_resubmit,
    } = await parseJsonBody(req, evaluateSubmissionSchema);

    const updated = await assignmentService.evaluateSubmission(
      parsePositiveIntId(submissionId, 'submission ID'),
      marks ?? null,
      feedback,
      user.id,
      {
        evaluation_status,
        incomplete_reason,
        allow_resubmit,
      }
    );
    return successResponse('Submission evaluated successfully', updated);
  } catch (err) {
    return handleApiError(err);
  }
}
