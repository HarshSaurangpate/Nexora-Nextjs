import { NextRequest } from 'next/server';
import { authService } from '@/features/auth/auth.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireAuthenticatedUser } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { changePasswordSchema } from '@/lib/validations/auth';

export async function PUT(req: NextRequest) {
  try {
    verifyCsrfOrigin(req);
    const user = await requireAuthenticatedUser(req);
    const { current_password, new_password, otp } = await parseJsonBody(
      req,
      changePasswordSchema
    );
    await authService.changePassword(
      user.id,
      current_password,
      new_password,
      otp
    );
    return successResponse('Password updated successfully');
  } catch (err) {
    return handleApiError(err);
  }
}
