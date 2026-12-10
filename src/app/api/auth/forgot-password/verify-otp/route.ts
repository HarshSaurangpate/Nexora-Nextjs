import { NextRequest } from 'next/server';
import { authService } from '@/features/auth/auth.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { verifyOtpSchema } from '@/lib/validations/auth';

export async function POST(req: NextRequest) {
  try {
    const { email, otp } = await parseJsonBody(req, verifyOtpSchema);
    const data = await authService.verifyForgotPasswordOtp(email, otp);
    return successResponse('Verification code confirmed', data);
  } catch (err) {
    return handleApiError(err);
  }
}
