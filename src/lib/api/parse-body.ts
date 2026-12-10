import { NextRequest } from 'next/server';
import { ZodType } from 'zod';
import { AppError } from './error-handler';

export async function parseJsonBody<T>(
  req: NextRequest,
  schema: ZodType<T>
): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new AppError('Invalid JSON request body', 400);
  }
  return schema.parse(raw);
}

export function parsePositiveIntId(rawId: string, label = 'ID'): number {
  const num = Number(rawId);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(`Invalid ${label}`, 400);
  }
  return num;
}
