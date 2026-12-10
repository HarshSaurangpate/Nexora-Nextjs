import { NextRequest } from 'next/server';
import { courseService } from '@/features/courses/course.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { addStudentSchema } from '@/lib/validations/course';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = requireRole(req, 'teacher');
    const { id } = await context.params;
    const students = await courseService.getEnrolledStudents(
      parsePositiveIntId(id, 'course ID'),
      user.id
    );
    return successResponse('Enrolled students retrieved', students);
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
    const { email } = await parseJsonBody(req, addStudentSchema);
    const students = await courseService.addStudentByEmail(
      parsePositiveIntId(id, 'course ID'),
      email,
      user.id
    );
    return successResponse('Student added to course', students, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
