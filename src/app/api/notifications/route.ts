import { NextRequest } from 'next/server';
import { notificationService } from '@/features/notifications/notification.service';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const { user } = authenticateRequest(req);
    const data = await notificationService.getNotifications(user.id);
    return successResponse('Notifications retrieved', data);
  } catch (err) {
    return handleApiError(err);
  }
}
