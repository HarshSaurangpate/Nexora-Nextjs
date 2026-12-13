import { NextRequest } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireTeacher } from '@/lib/auth/session';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ submissionId: string }> }
) {
  try {
    const user = await requireTeacher(req);
    const { submissionId } = await context.params;
    const submission = await assignmentService.getSubmissionDetails(
      parsePositiveIntId(submissionId, 'submission ID'),
      user
    );
    return successResponse('Submission details retrieved', submission);
  } catch (err) {
    return handleApiError(err);
  }
}
