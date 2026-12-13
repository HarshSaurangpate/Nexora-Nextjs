import jwt, { SignOptions } from 'jsonwebtoken';
import { jwtVerify } from 'jose';
import { JwtUserPayload } from '@/types';

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length < 16) {
    throw new Error('JWT_SECRET environment variable is missing or too short (minimum 16 characters).');
  }
  return secret;
}

export function generateToken(payload: Omit<JwtUserPayload, 'iat' | 'exp'>): string {
  const expiresIn = (process.env.JWT_EXPIRES_IN || '7d') as SignOptions['expiresIn'];
  return jwt.sign(payload, getJwtSecret(), { expiresIn });
}

export function signShortLivedToken(
  payload: Record<string, unknown>,
  expiresIn: SignOptions['expiresIn'] = '15m'
): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn });
}

export function verifyToken<T = JwtUserPayload>(token: string): T {
  return jwt.verify(token, getJwtSecret()) as T;
}

export async function verifyTokenEdge(token: string): Promise<JwtUserPayload | null> {
  try {
    const secret = getJwtSecret();
    const encoded = new TextEncoder().encode(secret);
    const { payload } = await jwtVerify(token, encoded);
    if (
      typeof payload.id === 'number' &&
      typeof payload.email === 'string' &&
      (payload.role === 'teacher' ||
        payload.role === 'student' ||
        payload.role === 'admin')
    ) {
      return {
        id: payload.id,
        email: payload.email,
        role: payload.role,
        token_version:
          typeof payload.token_version === 'number'
            ? payload.token_version
            : undefined,
        iat: payload.iat,
        exp: payload.exp,
      };
    }
    return null;
  } catch {
    return null;
  }
}
