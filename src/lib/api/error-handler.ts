
import { ZodError } from 'zod';
import { errorResponse, ValidationErrorDetail } from './response';

export class AppError extends Error {
  statusCode: number;
  errors?: ValidationErrorDetail[];

  constructor(
    message: string,
    statusCode = 500,
    errors?: ValidationErrorDetail[]
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.errors = errors;
  }
}

export function formatZodErrors(err: ZodError): ValidationErrorDetail[] {
  return err.issues.map((issue) => ({
    field: issue.path.join('.'),
    msg: issue.message,
    message: issue.message,
  }));
}

interface MySqlErrorLike {
  code?: string;
  statusCode?: number;
  message?: string;
}

export function handleApiError(err: unknown) {
  if (err instanceof AppError) {
    return errorResponse(err.message, err.statusCode, err.errors ?? null);
  }

  if (err instanceof ZodError) {
    return errorResponse('Validation failed', 400, formatZodErrors(err));
  }

  const dbErr = err as MySqlErrorLike;
  if (dbErr?.code === 'ER_DUP_ENTRY') {
    return errorResponse('Duplicate entry. This record already exists.', 409);
  }
  if (dbErr?.code === 'ER_NO_REFERENCED_ROW_2') {
    return errorResponse('Referenced record not found.', 400);
  }

  const statusCode =
    typeof dbErr?.statusCode === 'number' && dbErr.statusCode >= 400
      ? dbErr.statusCode
      : 500;

  if (statusCode >= 500) {
    console.error('API Error:', err);
  }

  const message =
    process.env.NODE_ENV === 'production' && statusCode >= 500
      ? 'Internal server error'
      : dbErr?.message || 'Internal server error';

  return errorResponse(message, statusCode);
}
