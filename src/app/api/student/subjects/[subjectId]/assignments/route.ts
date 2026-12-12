import { NextRequest } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ subjectId: string }> }
) {
  try {
    const user = requireRole(req, 'student');
    const { subjectId } = await context.params;
    const result = await assignmentService.getStudentSubjectAssignments(
      parsePositiveIntId(subjectId, 'subject ID'),
      user.id
    );
    return successResponse('Subject assignments retrieved', result);
  } catch (err) {
    return handleApiError(err);
  }
}
