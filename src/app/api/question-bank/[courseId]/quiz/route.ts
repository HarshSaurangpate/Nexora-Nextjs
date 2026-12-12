import { NextRequest } from 'next/server';
import { questionBankService } from '@/features/question-bank/question-bank.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ courseId: string }> }
) {
  try {
    const user = requireRole(req, 'student');
    const { courseId } = await context.params;
    const parsedCourseId = parsePositiveIntId(courseId, 'course ID');

    const rawModuleId = req.nextUrl.searchParams.get('moduleId');
    const moduleId = rawModuleId
      ? parsePositiveIntId(rawModuleId, 'subject ID')
      : undefined;

    const data = await questionBankService.getCourseQuestionBank(
      parsedCourseId,
      user.id,
      { moduleId, page: 1, limit: 1 }
    );

    return successResponse('Quiz options retrieved for course', {
      course: data.course,
      subjects: data.subjects || [],
      totalQuestions: data.stats.total_questions,
      topics: data.topics,
      questionSets: data.questionSets,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
