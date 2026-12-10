import { NextRequest } from 'next/server';
import { dashboardService } from '@/features/dashboard/dashboard.service';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const user = requireRole(req, 'student');
    const data = await dashboardService.getStudentDashboard(user.id);
    return successResponse('Student dashboard data', data);
  } catch (err) {
    return handleApiError(err);
  }
}
