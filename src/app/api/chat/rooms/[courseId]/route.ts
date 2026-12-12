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
    const roomData = await chatService.openCourseRoom(
      parsePositiveIntId(courseId, 'course ID'),
      user
    );
    return successResponse('Chat room loaded successfully', roomData);
  } catch (err) {
    return handleApiError(err);
  }
}
