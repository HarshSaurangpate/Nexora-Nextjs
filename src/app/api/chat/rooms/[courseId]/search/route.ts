import { NextRequest } from 'next/server';
import { chatService } from '@/features/chat/chat.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest } from '@/lib/auth/session';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ courseId: string }> }
) {
  try {
    const { user } = authenticateRequest(req);
    const { courseId } = await context.params;
    const q = req.nextUrl.searchParams.get('q') || '';
    const results = await chatService.searchRoomMessages(
      parsePositiveIntId(courseId, 'course ID'),
      user,
      q
    );
    return successResponse('Search results retrieved', results);
  } catch (err) {
    return handleApiError(err);
  }
}
