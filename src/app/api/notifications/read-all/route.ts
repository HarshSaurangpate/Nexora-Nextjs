import { NextRequest } from 'next/server';
import { notificationService } from '@/features/notifications/notification.service';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';

export async function PATCH(req: NextRequest) {
  try {
    verifyCsrfOrigin(req);
    const { user } = authenticateRequest(req);
    await notificationService.markAllAsRead(user.id);
    return successResponse('All notifications marked as read');
  } catch (err) {
    return handleApiError(err);
  }
}
