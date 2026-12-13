import { NextRequest } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { requireAuthenticatedUser, requireTeacher } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { createAssignmentSchema } from '@/lib/validations/assignment';
import { extractAssignmentRequest } from '@/lib/validations/assignment-request';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser(req);
    const assignments = await assignmentService.getAssignments(user);
    return successResponse('Assignments retrieved successfully', assignments);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    verifyCsrfOrigin(req);
    const user = await requireTeacher(req);
    const { rawBody, attachments } = await extractAssignmentRequest(req, user.id);

    const parsed = createAssignmentSchema.parse(rawBody);
    const assignment = await assignmentService.createAssignment(
      {
        ...parsed,
        attachment_url: attachments[0]?.file_url,
      },
      user.id,
      attachments
    );
    return successResponse('Assignment created successfully', assignment, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
