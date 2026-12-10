import { NextRequest } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = requireRole(req, 'teacher');
    const { id } = await context.params;
    const submissions = await assignmentService.getSubmissions(
      parsePositiveIntId(id, 'assignment ID'),
      user.id
    );
    return successResponse('Submissions retrieved successfully', submissions);
  } catch (err) {
    return handleApiError(err);
  }
}
