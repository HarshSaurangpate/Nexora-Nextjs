import { NextRequest } from 'next/server';
import { questionBankService } from '@/features/question-bank/question-bank.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ courseId: string; questionId: string }> }
) {
  try {
    const user = requireRole(req, 'student');
    const { courseId, questionId } = await context.params;
    const question = await questionBankService.getCourseQuestionDetail(
      parsePositiveIntId(courseId, 'course ID'),
      parsePositiveIntId(questionId, 'question ID'),
      user.id
    );
    return successResponse('Question retrieved successfully', question);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ courseId: string; questionId: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'student');
    const { courseId, questionId } = await context.params;
    await questionBankService.deleteOwnQuestion(
      parsePositiveIntId(courseId, 'course ID'),
      parsePositiveIntId(questionId, 'question ID'),
      user.id
    );
    return successResponse('Question deleted from Question Bank', {
      deleted: true,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
