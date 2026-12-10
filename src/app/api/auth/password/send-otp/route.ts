import { NextRequest } from 'next/server';
import { authService } from '@/features/auth/auth.service';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { enforceRateLimit } from '@/lib/security/rate-limit';

export async function POST(req: NextRequest) {
  try {
    verifyCsrfOrigin(req);
    const { user } = authenticateRequest(req);

    enforceRateLimit({
      namespace: 'auth-otp',
      key: `user:${user.id}`,
      windowMs: 15 * 60 * 1000,
      max: 15,
      message: 'Too many OTP requests. Please wait a moment before trying again.',
    });

    const data = await authService.sendUpdatePasswordOtp(user.id);
    return successResponse(
      'Verification code sent to your registered email',
      data
    );
  } catch (err) {
    return handleApiError(err);
  }
}
