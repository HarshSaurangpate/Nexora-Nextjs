import { NextRequest } from 'next/server';
import { chatService } from '@/features/chat/chat.service';
import { handleApiError } from '@/lib/api/error-handler';
import { successResponse } from '@/lib/api/response';
import { authenticateRequest } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const { user } = authenticateRequest(req);
    const courses = await chatService.listUserChatCourses(user);
    return successResponse('Chat courses retrieved successfully', courses);
  } catch (err) {
    return handleApiError(err);
  }
}
