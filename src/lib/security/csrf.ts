import { NextRequest } from 'next/server';
import { AppError } from '@/lib/api/error-handler';
import { AUTH_COOKIE_NAME } from '@/lib/auth/cookies';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Protects cookie-authenticated state-changing requests against CSRF
 * by validating the Origin/Referer header against the request Host or APP_URL.
 */
export function verifyCsrfOrigin(req: NextRequest): void {
  if (SAFE_METHODS.has(req.method.toUpperCase())) return;

  // Non-cookie Authorization Bearer requests are not vulnerable to ambient cookie CSRF
  const authHeader = req.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) return;

  const hasAuthCookie = Boolean(req.cookies.get(AUTH_COOKIE_NAME)?.value);
  if (!hasAuthCookie) return;

  const origin = req.headers.get('origin');
  const referer = req.headers.get('referer');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');

  const allowedOrigins = new Set<string>();
  if (host) {
    allowedOrigins.add(`http://${host}`);
    allowedOrigins.add(`https://${host}`);
  }
  if (process.env.APP_URL) {
    try {
      allowedOrigins.add(new URL(process.env.APP_URL).origin);
    } catch {
      // ignore invalid APP_URL
    }
  }

  const candidateOrigin = origin
    ? origin
    : referer
    ? (() => {
        try {
          return new URL(referer).origin;
        } catch {
          return null;
        }
      })()
    : null;

  if (!candidateOrigin || !allowedOrigins.has(candidateOrigin)) {
    throw new AppError('CSRF validation failed: untrusted request origin.', 403);
  }
}
