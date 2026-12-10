import { NextRequest } from 'next/server';
import { AppError } from '@/lib/api/error-handler';

interface RateLimitBucket {
  timestamps: number[];
}

declare global {
  var __edusphereRateLimitStore: Map<string, Map<string, RateLimitBucket>> | undefined;
}

const rootStore =
  globalThis.__edusphereRateLimitStore ??
  (globalThis.__edusphereRateLimitStore = new Map());

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return req.headers.get('x-real-ip') || 'unknown';
}

export function enforceRateLimit(options: {
  namespace: string;
  key: string;
  windowMs: number;
  max: number;
  message?: string;
}): void {
  const {
    namespace,
    key,
    windowMs,
    max,
    message = 'Too many requests. Please wait a moment and try again.',
  } = options;

  let nsMap = rootStore.get(namespace);
  if (!nsMap) {
    nsMap = new Map();
    rootStore.set(namespace, nsMap);
  }

  const now = Date.now();
  const existing = nsMap.get(key)?.timestamps ?? [];
  const valid = existing.filter((ts: number) => now - ts < windowMs);

  if (valid.length >= max) {
    throw new AppError(message, 429);
  }

  valid.push(now);
  nsMap.set(key, { timestamps: valid });
}
