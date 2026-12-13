import { NextRequest } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireTeacher } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { requestResubmissionSchema } from '@/lib/validations/assignment';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ submissionId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = await requireTeacher(req);
    const { submissionId } = await context.params;
    const { reason } = await parseJsonBody(req, requestResubmissionSchema);

    const updated = await assignmentService.requestResubmission(
      parsePositiveIntId(submissionId, 'submission ID'),
      user.id,
      reason
    );
    return successResponse(
      'Resubmission enabled for student',
      updated
    );
  } catch (err) {
    return handleApiError(err);
  }
}
