import { NextRequest } from 'next/server';
import { authService } from '@/features/auth/auth.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { resetPasswordSchema } from '@/lib/validations/auth';

export async function POST(req: NextRequest) {
  try {
    const { email, reset_token, otp, new_password } = await parseJsonBody(
      req,
      resetPasswordSchema
    );
    await authService.resetForgotPassword({
      email,
      reset_token,
      otp,
      new_password,
    });
    return successResponse('Password reset successful. You can now sign in.');
  } catch (err) {
    return handleApiError(err);
  }
}
