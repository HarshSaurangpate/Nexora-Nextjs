import { NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { AUTH_COOKIE_NAME } from './cookies';
import { verifyToken } from './jwt';
import { AppError } from '@/lib/api/error-handler';
import { authRepository } from '@/features/auth/auth.repository';
import {
  getCachedAuthUser,
  setCachedAuthUser,
} from '@/lib/auth/session-cache';
import { recordAuthTiming } from '@/lib/observability/perf';
import { JwtUserPayload, User, UserRole } from '@/types';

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

async function loadVerifiedUser(
  req: NextRequest,
  ...allowedRoles: UserRole[]
): Promise<User> {
  const startedAt = performance.now();
  const { user: decoded } = authenticateRequest(req);

  // Fast fail on mismatched JWT role before hitting DB
  if (allowedRoles.length > 0 && !allowedRoles.includes(decoded.role)) {
    throw new AppError('Access denied. Insufficient permissions.', 403);
  }

  const loader = authRepository.findById;
  let cacheHit = false;
  let dbUser = getCachedAuthUser(decoded.id, loader);
  if (dbUser) {
    cacheHit = true;
  } else {
    dbUser = await loader.call(authRepository, decoded.id);
    if (dbUser) {
      setCachedAuthUser(decoded.id, dbUser, loader);
    }
  }
  recordAuthTiming(performance.now() - startedAt, cacheHit);

  if (!dbUser) {
    throw new AppError('User account no longer exists. Please sign in again.', 401);
  }

  const status = dbUser.account_status ?? 'ACTIVE';
  if (status === 'PENDING') {
    throw new AppError(
      'Your teacher account is pending administrator approval.',
      403
    );
  }
  if (status === 'SUSPENDED') {
    throw new AppError(
      'Your account has been suspended. Access has been revoked.',
      403
    );
  }
  if (status === 'REJECTED') {
    throw new AppError(
      'Your teacher application was rejected. Access denied.',
      403
    );
  }

  const dbTokenVersion = Number(dbUser.token_version ?? 1);
  const jwtTokenVersion = Number(decoded.token_version ?? 1);
  if (jwtTokenVersion !== dbTokenVersion) {
    throw new AppError(
      'Session has been invalidated. Please sign in again.',
      401
    );
  }

  // Trust database role as source of truth
  if (allowedRoles.length > 0 && !allowedRoles.includes(dbUser.role)) {
    throw new AppError('Access denied. Insufficient permissions.', 403);
  }

  return dbUser;
}

/**
 * Verifies JWT signature AND validates the user's current database identity, role,
 * account_status (must be ACTIVE), and token_version (session revocation).
 */
export async function requireAuthenticatedUser(
  req: NextRequest,
  ...allowedRoles: UserRole[]
): Promise<JwtUserPayload> {
  const dbUser = await loadVerifiedUser(req, ...allowedRoles);
  return {
    id: dbUser.id,
    email: dbUser.email,
    role: dbUser.role,
    token_version: Number(dbUser.token_version ?? 1),
  };
}

/**
 * Verifies JWT + database status/role/token_version and returns the full User
 * profile in a single database query (avoiding duplicate lookups in /api/auth/me).
 */
export async function requireAuthenticatedProfile(
  req: NextRequest,
  ...allowedRoles: UserRole[]
): Promise<User> {
  return loadVerifiedUser(req, ...allowedRoles);
}

export function requireStudent(req: NextRequest): Promise<JwtUserPayload> {
  return requireAuthenticatedUser(req, 'student');
}

export function requireTeacher(req: NextRequest): Promise<JwtUserPayload> {
  return requireAuthenticatedUser(req, 'teacher');
}

export function requireAdmin(req: NextRequest): Promise<JwtUserPayload> {
  return requireAuthenticatedUser(req, 'admin');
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
