import { NextRequest } from 'next/server';
import { authService } from '@/features/auth/auth.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { setAuthCookie } from '@/lib/auth/cookies';
import { enforceRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { registerSchema } from '@/lib/validations/auth';

export async function POST(req: NextRequest) {
  try {
    enforceRateLimit({
      namespace: 'auth-register',
      key: `ip:${getClientIp(req)}`,
      windowMs: 15 * 60 * 1000,
      max: 20,
      message: 'Too many registration attempts. Please try again later.',
    });

    const data = await parseJsonBody(req, registerSchema);
    const result = await authService.register({
      full_name: data.full_name,
      email: data.email,
      password: data.password,
      role: data.role,
      verification_token: data.verification_token,
      otp: data.otp,
    });

    const res = successResponse(
      'Registration successful',
      { user: result.user },
      201
    );
    setAuthCookie(res, result.token);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
