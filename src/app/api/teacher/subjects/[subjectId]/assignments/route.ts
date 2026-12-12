import { NextRequest } from 'next/server';
import { assignmentRepository } from '@/features/assignments/assignment.repository';
import { assignmentService } from '@/features/assignments/assignment.service';
import { AppError, handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { createAssignmentSchema } from '@/lib/validations/assignment';
import { extractAssignmentRequest } from '@/lib/validations/assignment-request';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ subjectId: string }> }
) {
  try {
    const user = requireRole(req, 'teacher');
    const { subjectId } = await context.params;
    const includeArchived =
      req.nextUrl.searchParams.get('includeArchived') === '1';

    const result = await assignmentService.getTeacherSubjectAssignments(
      parsePositiveIntId(subjectId, 'subject ID'),
      user.id,
      includeArchived
    );
    return successResponse('Subject assignments retrieved', result);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ subjectId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { subjectId } = await context.params;
    const parsedSubjectId = parsePositiveIntId(subjectId, 'subject ID');

    const subject = await assignmentRepository.findSubjectById(parsedSubjectId);
    if (!subject) throw new AppError('Subject not found', 404);

    const { rawBody, attachments } = await extractAssignmentRequest(req, user.id);

    const parsed = createAssignmentSchema.parse({
      ...rawBody,
      course_id: subject.course_id,
      module_id: parsedSubjectId,
    });

    const created = await assignmentService.createAssignment(
      {
        ...parsed,
        attachment_url: attachments[0]?.file_url,
      },
      user.id,
      attachments
    );

    return successResponse('Assignment created successfully', created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
