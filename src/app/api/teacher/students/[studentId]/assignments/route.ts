import { NextRequest } from 'next/server';
import { teacherStudentsService } from '@/features/students/teacher-students.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireTeacher } from '@/lib/auth/session';
import { teacherStudentCourseScopeSchema } from '@/lib/validations/student';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ studentId: string }> }
) {
  try {
    const teacher = await requireTeacher(req);
    const { studentId } = await context.params;
    const { course_id } = teacherStudentCourseScopeSchema.parse({
      course_id: req.nextUrl.searchParams.get('course_id') ?? undefined,
    });

    const assignments = await teacherStudentsService.getStudentAssignments(
      teacher.id,
      parsePositiveIntId(studentId, 'student ID'),
      course_id
    );
    return successResponse('Student assignment performance retrieved', assignments);
  } catch (err) {
    return handleApiError(err);
  }
}
