import { NextRequest } from 'next/server';
import { courseService } from '@/features/courses/course.service';
import { AppError, handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = authenticateRequest(req);
    const { id } = await context.params;
    const course = await courseService.getCourseById(
      parsePositiveIntId(id, 'course ID'),
      user
    );
    return successResponse('Course retrieved successfully', course);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    authenticateRequest(req);
    await context.params;
    throw new AppError(
      'Course modification is restricted to administrators.',
      403
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    authenticateRequest(req);
    await context.params;
    throw new AppError(
      'Course deletion is restricted to administrators.',
      403
    );
  } catch (err) {
    return handleApiError(err);
  }
}
