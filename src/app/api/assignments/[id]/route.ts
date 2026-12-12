import { NextRequest } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest, requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { updateAssignmentSchema } from '@/lib/validations/assignment';
import { extractAssignmentRequest } from '@/lib/validations/assignment-request';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = authenticateRequest(req);
    const { id } = await context.params;
    const assignment = await assignmentService.getAssignmentById(
      parsePositiveIntId(id, 'assignment ID'),
      user
    );
    return successResponse('Assignment retrieved successfully', assignment);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { id } = await context.params;
    const assignmentId = parsePositiveIntId(id, 'assignment ID');

    const { rawBody, attachments, removeAttachmentIds } =
      await extractAssignmentRequest(req, user.id);

    const parsed = updateAssignmentSchema.parse(rawBody);
    const assignment = await assignmentService.updateAssignment(
      assignmentId,
      parsed,
      user.id,
      attachments,
      removeAttachmentIds
    );
    return successResponse('Assignment updated successfully', assignment);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { id } = await context.params;
    const deleted = await assignmentService.deleteAssignment(
      parsePositiveIntId(id, 'assignment ID'),
      user.id
    );
    return successResponse('Assignment deleted successfully', { deleted });
  } catch (err) {
    return handleApiError(err);
  }
}
