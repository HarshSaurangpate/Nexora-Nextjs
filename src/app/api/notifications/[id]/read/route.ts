import { NextRequest } from 'next/server';
import { notificationService } from '@/features/notifications/notification.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const { user } = authenticateRequest(req);
    const { id } = await context.params;
    await notificationService.markAsRead(
      parsePositiveIntId(id, 'notification ID'),
      user.id
    );
    return successResponse('Notification marked as read');
  } catch (err) {
    return handleApiError(err);
  }
}
