import { NextResponse } from 'next/server';

export interface ValidationErrorDetail {
  field?: string;
  msg: string;
  message: string;
}

export function successResponse<T>(
  message: string,
  data: T | null = null,
  status = 200
) {
  const body: { success: true; message: string; data?: T } = {
    success: true,
    message,
  };
  if (data !== null && data !== undefined) {
    body.data = data;
  }
  return NextResponse.json(body, { status });
}

export function errorResponse(
  message: string,
  status = 500,
  errors: ValidationErrorDetail[] | null = null
) {
  const body: {
    success: false;
    message: string;
    errors?: ValidationErrorDetail[];
  } = {
    success: false,
    message,
  };
  if (errors && errors.length > 0) {
    body.errors = errors;
  }
  return NextResponse.json(body, { status });
}
