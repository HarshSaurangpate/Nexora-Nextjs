import { NextRequest } from 'next/server';
import { authService } from '@/features/auth/auth.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { enforceRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { emailOnlySchema } from '@/lib/validations/auth';

export async function POST(req: NextRequest) {
  try {
    enforceRateLimit({
      namespace: 'auth-otp',
      key: `ip:${getClientIp(req)}`,
      windowMs: 15 * 60 * 1000,
      max: 15,
      message: 'Too many OTP requests. Please wait a moment before trying again.',
    });

    const { email } = await parseJsonBody(req, emailOnlySchema);
    const data = await authService.sendForgotPasswordOtp(email);
    return successResponse('Password reset code sent to your email', data);
  } catch (err) {
    return handleApiError(err);
  }
}
