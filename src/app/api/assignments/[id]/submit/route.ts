import { NextRequest } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { saveUploadedFile } from '@/lib/security/upload';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'student');
    const { id } = await context.params;
    const assignmentId = parsePositiveIntId(id, 'assignment ID');

    const contentType = req.headers.get('content-type') || '';
    let fileUrl: string | null = null;
    let submissionText: string | null = null;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const textVal = formData.get('submission_text');
      if (typeof textVal === 'string') {
        submissionText = textVal;
      }
      const file = formData.get('file');
      if (file instanceof File && file.size > 0) {
        const uploaded = await saveUploadedFile(file, 'assignments');
        fileUrl = uploaded.url;
      }
    } else {
      const body = (await req.json()) as { submission_text?: string };
      submissionText = body.submission_text ?? null;
    }

    const submission = await assignmentService.submitAssignment(
      assignmentId,
      user.id,
      fileUrl,
      submissionText
    );
    return successResponse(
      'Assignment submitted successfully',
      submission,
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
