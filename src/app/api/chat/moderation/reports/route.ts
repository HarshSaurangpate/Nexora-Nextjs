import { NextRequest } from 'next/server';
import { chatService } from '@/features/chat/chat.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const user = requireRole(req, 'teacher');
    const rawCourseId = req.nextUrl.searchParams.get('courseId');
    const courseId = rawCourseId
      ? parsePositiveIntId(rawCourseId, 'course ID')
      : undefined;
    const status = req.nextUrl.searchParams.get('status') || undefined;

    const reports = await chatService.getModerationReports(user, {
      courseId,
      status,
    });
    return successResponse('Moderation reports retrieved', reports);
  } catch (err) {
    return handleApiError(err);
  }
}
