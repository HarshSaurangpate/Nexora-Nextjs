import { NextRequest } from 'next/server';
import { courseService } from '@/features/courses/course.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { updateModuleSchema } from '@/lib/validations/course';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string; moduleId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { id, moduleId } = await context.params;
    const parsed = await parseJsonBody(req, updateModuleSchema);
    const mod = await courseService.updateCourseModule(
      parsePositiveIntId(id, 'course ID'),
      parsePositiveIntId(moduleId, 'module ID'),
      parsed,
      user.id
    );
    return successResponse('Module updated successfully', mod);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string; moduleId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { id, moduleId } = await context.params;
    await courseService.deleteCourseModule(
      parsePositiveIntId(id, 'course ID'),
      parsePositiveIntId(moduleId, 'module ID'),
      user.id
    );
    return successResponse('Module deleted successfully');
  } catch (err) {
    return handleApiError(err);
  }
}
