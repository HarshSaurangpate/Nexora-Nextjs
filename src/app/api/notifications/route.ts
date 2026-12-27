import { NextRequest } from 'next/server';
import { notificationService } from '@/features/notifications/notification.service';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest } from '@/lib/auth/session';
import { observeApiRoute } from '@/lib/observability/perf';

export async function GET(req: NextRequest) {
  return observeApiRoute(req, '/api/notifications', async () => {
    try {
      const { user } = authenticateRequest(req);
      const data = await notificationService.getNotifications(user.id);
      const res = successResponse('Notifications retrieved', data);
      res.headers.set('Cache-Control', 'private, no-store');
      return res;
    } catch (err) {
      return handleApiError(err);
    }
  });
}
