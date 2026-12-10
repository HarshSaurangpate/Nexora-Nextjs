import { NextRequest } from 'next/server';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { clearAuthCookie } from '@/lib/auth/cookies';
import { authenticateRequest } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';

export async function POST(req: NextRequest) {
  try {
    verifyCsrfOrigin(req);
    authenticateRequest(req);
    const res = successResponse('Logout successful');
    clearAuthCookie(res);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
