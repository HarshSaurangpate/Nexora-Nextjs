import { NextRequest } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { updateAssignmentSchema } from '@/lib/validations/assignment';
import { extractAssignmentRequest } from '@/lib/validations/assignment-request';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ assignmentId: string }> }
) {
  try {
    const user = requireRole(req, 'teacher');
    const { assignmentId } = await context.params;
    const assignment = await assignmentService.getAssignmentById(
      parsePositiveIntId(assignmentId, 'assignment ID'),
      user
    );
    return successResponse('Assignment retrieved', assignment);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ assignmentId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { assignmentId } = await context.params;
    const id = parsePositiveIntId(assignmentId, 'assignment ID');

    const { rawBody, attachments, removeAttachmentIds } =
      await extractAssignmentRequest(req, user.id);

    const parsed = updateAssignmentSchema.parse(rawBody);
    const updated = await assignmentService.updateAssignment(
      id,
      parsed,
      user.id,
      attachments,
      removeAttachmentIds
    );
    return successResponse('Assignment updated successfully', updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ assignmentId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { assignmentId } = await context.params;
    const deleted = await assignmentService.deleteAssignment(
      parsePositiveIntId(assignmentId, 'assignment ID'),
      user.id
    );
    return successResponse('Assignment deleted successfully', { deleted });
  } catch (err) {
    return handleApiError(err);
  }
}
