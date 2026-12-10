import { NextRequest } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest, requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { saveUploadedFile } from '@/lib/security/upload';
import { createAssignmentSchema } from '@/lib/validations/assignment';

export async function GET(req: NextRequest) {
  try {
    const { user } = authenticateRequest(req);
    const assignments = await assignmentService.getAssignments(user);
    return successResponse('Assignments retrieved successfully', assignments);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');

    const contentType = req.headers.get('content-type') || '';
    let rawBody: Record<string, unknown> = {};
    let attachmentUrl: string | undefined;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const fields = [
        'course_id',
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
            rawBody[f] = val === '' && f === 'due_date' ? undefined : val;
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

    const parsed = createAssignmentSchema.parse(rawBody);
    const assignment = await assignmentService.createAssignment(
      { ...parsed, attachment_url: attachmentUrl },
      user.id
    );
    return successResponse('Assignment created successfully', assignment, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
