import { NextRequest } from 'next/server';
import { teacherStudentsService } from '@/features/students/teacher-students.service';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { requireTeacher } from '@/lib/auth/session';
import { teacherStudentsQuerySchema } from '@/lib/validations/student';

export async function GET(req: NextRequest) {
  try {
    const teacher = await requireTeacher(req);
    const sp = req.nextUrl.searchParams;
    const query = teacherStudentsQuerySchema.parse({
      course_id: sp.get('course_id') ?? undefined,
      search: sp.get('search') ?? undefined,
      account_status: sp.get('account_status') ?? undefined,
      enrollment_status: sp.get('enrollment_status') ?? undefined,
      sort: sp.get('sort') ?? undefined,
      page: sp.get('page') ?? undefined,
      limit: sp.get('limit') ?? undefined,
    });

    const data = await teacherStudentsService.getStudentDirectory(
      teacher.id,
      query
    );
    return successResponse('Student directory retrieved', data);
  } catch (err) {
    return handleApiError(err);
  }
}
