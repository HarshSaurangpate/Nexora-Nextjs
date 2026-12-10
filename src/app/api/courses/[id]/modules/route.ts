import { NextRequest } from 'next/server';
import { courseService } from '@/features/courses/course.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest, requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { createModuleSchema } from '@/lib/validations/course';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = authenticateRequest(req);
    const { id } = await context.params;
    const modules = await courseService.getCourseModules(
      parsePositiveIntId(id, 'course ID'),
      user
    );
    return successResponse('Course modules retrieved', modules);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { id } = await context.params;
    const parsed = await parseJsonBody(req, createModuleSchema);
    const mod = await courseService.createCourseModule(
      parsePositiveIntId(id, 'course ID'),
      parsed,
      user.id
    );
    return successResponse('Module created successfully', mod, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
