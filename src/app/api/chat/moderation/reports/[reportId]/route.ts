import { NextRequest } from 'next/server';
import { chatService } from '@/features/chat/chat.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { reviewReportSchema } from '@/lib/validations/chat';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ reportId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { reportId } = await context.params;
    const body = await parseJsonBody(req, reviewReportSchema);

    const updated = await chatService.reviewModerationReport(
      parsePositiveIntId(reportId, 'report ID'),
      user,
      body
    );
    return successResponse('Report updated successfully', updated);
  } catch (err) {
    return handleApiError(err);
  }
}
