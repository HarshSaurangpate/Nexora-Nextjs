import { NextRequest } from 'next/server';
import { authService } from '@/features/auth/auth.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { setAuthCookie } from '@/lib/auth/cookies';
import { enforceRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { loginSchema } from '@/lib/validations/auth';

export async function POST(req: NextRequest) {
  try {
    enforceRateLimit({
      namespace: 'auth-login',
      key: `ip:${getClientIp(req)}`,
      windowMs: 15 * 60 * 1000,
      max: 25,
      message: 'Too many login attempts. Please try again in a few minutes.',
    });

    const { email, password } = await parseJsonBody(req, loginSchema);
    const result = await authService.login(email, password);

    const res = successResponse('Login successful', { user: result.user });
    setAuthCookie(res, result.token);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
