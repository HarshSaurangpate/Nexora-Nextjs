import { NextRequest } from 'next/server';
import { courseService } from '@/features/courses/course.service';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest, requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { saveUploadedFile } from '@/lib/security/upload';
import { createCourseSchema } from '@/lib/validations/course';

export async function GET(req: NextRequest) {
  try {
    const { user } = authenticateRequest(req);
    const courses = await courseService.getAllCourses(user);
    return successResponse('Courses retrieved successfully', courses);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');

    const contentType = req.headers.get('content-type') || '';
    let rawBody: Record<string, unknown> = {};
    let thumbnailUrl: string | null = null;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      rawBody = {
        title: formData.get('title'),
        course_code: formData.get('course_code'),
        category: formData.get('category') ?? undefined,
        description: formData.get('description') ?? undefined,
      };
      const file = formData.get('thumbnail');
      if (file instanceof File && file.size > 0) {
        const uploaded = await saveUploadedFile(file, 'thumbnails');
        thumbnailUrl = uploaded.url;
      }
    } else {
      rawBody = await req.json();
    }

    const parsed = createCourseSchema.parse(rawBody);
    const course = await courseService.createCourse(
      { ...parsed, thumbnail_url: thumbnailUrl },
      user.id
    );
    return successResponse('Course created successfully', course, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
