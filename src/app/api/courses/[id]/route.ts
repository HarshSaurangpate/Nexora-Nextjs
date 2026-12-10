import { NextRequest } from 'next/server';
import { courseService } from '@/features/courses/course.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest, requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { saveUploadedFile } from '@/lib/security/upload';
import { updateCourseSchema } from '@/lib/validations/course';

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
    const user = requireRole(req, 'teacher');
    const { id } = await context.params;
    const courseId = parsePositiveIntId(id, 'course ID');

    const contentType = req.headers.get('content-type') || '';
    let rawBody: Record<string, unknown> = {};
    let thumbnailUrl: string | undefined;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const fields = ['title', 'course_code', 'category', 'description'];
      for (const f of fields) {
        if (formData.has(f)) {
          rawBody[f] = formData.get(f);
        }
      }
      const file = formData.get('thumbnail');
      if (file instanceof File && file.size > 0) {
        const uploaded = await saveUploadedFile(file, 'thumbnails');
        thumbnailUrl = uploaded.url;
      }
    } else {
      rawBody = await req.json();
    }

    const parsed = updateCourseSchema.parse(rawBody);
    const updatePayload =
      thumbnailUrl !== undefined
        ? { ...parsed, thumbnail_url: thumbnailUrl }
        : parsed;

    const course = await courseService.updateCourse(
      courseId,
      updatePayload,
      user.id
    );
    return successResponse('Course updated successfully', course);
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
    const user = requireRole(req, 'teacher');
    const { id } = await context.params;
    await courseService.deleteCourse(
      parsePositiveIntId(id, 'course ID'),
      user.id
    );
    return successResponse('Course deleted successfully');
  } catch (err) {
    return handleApiError(err);
  }
}
