import { NextRequest } from 'next/server';
import { adminTeachersService } from '@/features/admin/admin-teachers.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireAdmin } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { adminCreateTeacherSchema } from '@/lib/validations/auth';
import { AccountStatus } from '@/types';

const VALID_STATUSES = new Set<string>([
  'ALL',
  'PENDING',
  'ACTIVE',
  'REJECTED',
  'SUSPENDED',
]);

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const rawStatus = req.nextUrl.searchParams.get('status') || 'ALL';
    const status = VALID_STATUSES.has(rawStatus)
      ? (rawStatus as AccountStatus | 'ALL')
      : 'ALL';
    const data = await adminTeachersService.listTeachers(status);
    return successResponse('Teachers retrieved successfully', data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    verifyCsrfOrigin(req);
    const admin = await requireAdmin(req);
    const body = await parseJsonBody(req, adminCreateTeacherSchema);
    const created = await adminTeachersService.createOrInviteTeacher(
      body,
      admin.id
    );
    return successResponse(
      body.mode === 'invite'
        ? 'Teacher invitation created'
        : 'Teacher account created successfully',
      created,
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
