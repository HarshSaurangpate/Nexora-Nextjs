import { NextRequest } from 'next/server';
import { questionBankService } from '@/features/question-bank/question-bank.service';
import {
  parseAndValidateQuestionTxt,
  validateAndReadTxtFile,
} from '@/features/question-bank/txt-parser.service';
import { AppError, handleApiError } from '@/lib/api/error-handler';
import { parseJsonBody, parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { enforceRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { confirmUploadSetSchema } from '@/lib/validations/question-bank';

export async function POST(req: NextRequest) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'student');

    enforceRateLimit({
      namespace: 'qb-upload',
      key: `user:${user.id}:ip:${getClientIp(req)}`,
      windowMs: 10 * 60 * 1000,
      max: 30,
      message: 'Too many question bank upload requests. Please wait a moment.',
    });

    const contentType = (req.headers.get('content-type') || '').toLowerCase();

    if (contentType.includes('application/json')) {
      const body = await parseJsonBody(req, confirmUploadSetSchema);
      const saved = await questionBankService.saveUploadedQuestions(
        user.id,
        body
      );
      return successResponse(
        'Question set uploaded and published to course Question Bank',
        saved,
        201
      );
    }

    const formData = await req.formData().catch(() => null);
    if (!formData) {
      throw new AppError('Invalid upload request payload.', 400);
    }

    const rawCourseId = formData.get('courseId');
    const courseId = parsePositiveIntId(String(rawCourseId || ''), 'courseId');
    const rawModuleId = formData.get('moduleId');
    const moduleId =
      typeof rawModuleId === 'string' && rawModuleId.trim()
        ? parsePositiveIntId(rawModuleId, 'subject ID')
        : null;
    const file = formData.get('file');
    if (!(file instanceof File)) {
      throw new AppError('Please attach a .txt file under the "file" field.', 400);
    }

    const topicVal = formData.get('topic');
    const defaultTopic =
      typeof topicVal === 'string' && topicVal.trim() ? topicVal.trim() : null;
    const titleVal = formData.get('title');
    const customTitle =
      typeof titleVal === 'string' && titleVal.trim() ? titleVal.trim() : undefined;
    const action = String(formData.get('action') || 'preview').toLowerCase();

    if (action === 'save') {
      await questionBankService.ensureStudentEnrolled(courseId, user.id);
      const subjectMod = await questionBankService.resolveCourseSubject(
        courseId,
        moduleId
      );
      const effectiveTopic =
        defaultTopic || (subjectMod ? subjectMod.title.slice(0, 100) : null);
      const { text, fileName } = await validateAndReadTxtFile(file);
      const parsed = parseAndValidateQuestionTxt(text, effectiveTopic);
      const saved = await questionBankService.saveUploadedQuestions(user.id, {
        courseId,
        moduleId,
        title: customTitle,
        originalFileName: fileName,
        topic: effectiveTopic,
        questions: parsed,
      });
      return successResponse(
        'Question set uploaded and published to course Question Bank',
        saved,
        201
      );
    }

    const preview = await questionBankService.previewTxtUpload(
      courseId,
      user.id,
      file,
      defaultTopic,
      moduleId
    );

    return successResponse(
      'TXT file parsed and validated successfully',
      preview,
      200
    );
  } catch (err) {
    return handleApiError(err);
  }
}
