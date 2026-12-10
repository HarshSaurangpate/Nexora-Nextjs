import { NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { AUTH_COOKIE_NAME } from './cookies';
import { verifyToken } from './jwt';
import { AppError } from '@/lib/api/error-handler';
import { JwtUserPayload, UserRole } from '@/types';

export function extractTokenFromRequest(req: NextRequest): {
  token: string | null;
  source: 'cookie' | 'bearer' | null;
} {
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) {
      return { token: bearer, source: 'bearer' };
    }
  }

  const cookieToken = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  if (cookieToken) {
    return { token: cookieToken, source: 'cookie' };
  }

  return { token: null, source: null };
}

export function authenticateRequest(req: NextRequest): {
  user: JwtUserPayload;
  source: 'cookie' | 'bearer';
} {
  const { token, source } = extractTokenFromRequest(req);
  if (!token || !source) {
    throw new AppError('Access denied. No token provided.', 401);
  }

  try {
    const decoded = verifyToken<JwtUserPayload>(token);
    if (!decoded || !decoded.id || !decoded.role) {
      throw new AppError('Invalid token.', 401);
    }
    return { user: decoded, source };
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err instanceof Error && err.name === 'TokenExpiredError') {
      throw new AppError('Token expired. Please login again.', 401);
    }
    throw new AppError('Invalid token.', 401);
  }
}

export function requireRole(req: NextRequest, ...roles: UserRole[]): JwtUserPayload {
  const { user } = authenticateRequest(req);
  if (roles.length > 0 && !roles.includes(user.role)) {
    throw new AppError('Access denied. Insufficient permissions.', 403);
  }
  return user;
}

export async function getServerSessionUser(): Promise<JwtUserPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
    if (!token) return null;
    const decoded = verifyToken<JwtUserPayload>(token);
    if (!decoded?.id || !decoded?.role) return null;
    return decoded;
  } catch {
    return null;
  }
}
