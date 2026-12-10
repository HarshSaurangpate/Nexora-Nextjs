import { NextRequest } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest, requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { saveUploadedFile } from '@/lib/security/upload';
import { updateAssignmentSchema } from '@/lib/validations/assignment';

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

    const contentType = req.headers.get('content-type') || '';
    let rawBody: Record<string, unknown> = {};
    let attachmentUrl: string | undefined;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const fields = [
        'title',
        'description',
        'instructions',
        'due_date',
        'max_marks',
        'allow_late_submission',
      ];
      for (const f of fields) {
        if (formData.has(f)) {
          const val = formData.get(f);
          if (typeof val === 'string') {
            rawBody[f] = val === '' && f === 'due_date' ? null : val;
          }
        }
      }
      const file = formData.get('file');
      if (file instanceof File && file.size > 0) {
        const uploaded = await saveUploadedFile(file, 'assignments');
        attachmentUrl = uploaded.url;
      }
    } else {
      rawBody = await req.json();
    }

    const parsed = updateAssignmentSchema.parse(rawBody);
    const updatePayload =
      attachmentUrl !== undefined
        ? { ...parsed, attachment_url: attachmentUrl }
        : parsed;

    const assignment = await assignmentService.updateAssignment(
      assignmentId,
      updatePayload,
      user.id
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
    await assignmentService.deleteAssignment(
      parsePositiveIntId(id, 'assignment ID'),
      user.id
    );
    return successResponse('Assignment deleted successfully');
  } catch (err) {
    return handleApiError(err);
  }
}
