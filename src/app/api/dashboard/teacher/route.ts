import { NextRequest } from 'next/server';
import { dashboardService } from '@/features/dashboard/dashboard.service';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const user = requireRole(req, 'teacher');
    const data = await dashboardService.getTeacherDashboard(user.id);
    return successResponse('Teacher dashboard data', data);
  } catch (err) {
    return handleApiError(err);
  }
}
