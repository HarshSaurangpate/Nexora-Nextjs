import { NextRequest } from 'next/server';
import { authService } from '@/features/auth/auth.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import {
  requireAuthenticatedProfile,
  requireAuthenticatedUser,
} from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { updateProfileSchema } from '@/lib/validations/auth';

export async function GET(req: NextRequest) {
  try {
    const profile = await requireAuthenticatedProfile(req);
    return successResponse('Profile retrieved successfully', profile);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    verifyCsrfOrigin(req);
    const user = await requireAuthenticatedUser(req);
    const body = await parseJsonBody(req, updateProfileSchema);
    const updated = await authService.updateProfile(user.id, body);
    return successResponse('Profile updated successfully', updated);
  } catch (err) {
    return handleApiError(err);
  }
}
