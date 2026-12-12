import { AppError } from '@/lib/api/error-handler';
import { courseRepository } from '@/features/courses/course.repository';
import { notificationRepository } from '@/features/notifications/notification.repository';
import {
  ParsedQuestionDraft,
  QbQuizMode,
  QuestionOption,
} from '@/types';
import { questionBankRepository } from './question-bank.repository';
import {
  computeQuestionHash,
  parseAndValidateQuestionTxt,
  validateAndReadTxtFile,
} from './txt-parser.service';

export const questionBankService = {
  async ensureStudentEnrolled(courseId: number, studentId: number) {
    const course = await courseRepository.findById(courseId);
    if (!course) {
      throw new AppError('Course not found', 404);
    }
    const enrolled = await courseRepository.isEnrolled(courseId, studentId);
    if (!enrolled) {
      throw new AppError(
        'Access denied. You must be enrolled in this course to access its Question Bank.',
        403
      );
    }
    return course;
  },

  async resolveCourseSubject(
    courseId: number,
    moduleId?: number | null
  ) {
    if (!moduleId) return null;
    const mod = await courseRepository.getModuleById(moduleId);
    if (!mod || mod.course_id !== courseId) {
      throw new AppError(
        'Selected subject does not belong to this course.',
        400
      );
    }
    return mod;
  },

  async getCourseQuestionBank(
    courseId: number,
    studentId: number,
    filters: {
      moduleId?: number;
      filter?: 'all' | 'my' | 'others';
      topic?: string;
      search?: string;
      page?: number;
      limit?: number;
    } = {}
  ) {
    const course = await this.ensureStudentEnrolled(courseId, studentId);
    if (filters.moduleId) {
      await this.resolveCourseSubject(courseId, filters.moduleId);
    }
    const data = await questionBankRepository.getCourseQuestions(
      courseId,
      studentId,
      filters
    );
    return {
      course: {
        id: course.id,
        title: course.title,
        course_code: course.course_code,
        category: course.category,
      },
      subjects: data.subjects || [],
      ...data,
    };
  },

  async getCourseQuestionDetail(
    courseId: number,
    questionId: number,
    studentId: number
  ) {
    await this.ensureStudentEnrolled(courseId, studentId);
    const question = await questionBankRepository.getQuestionById(
      courseId,
      questionId
    );
    if (!question) {
      throw new AppError('Question not found', 404);
    }
    return question;
  },

  async deleteOwnQuestion(
    courseId: number,
    questionId: number,
    studentId: number
  ) {
    await this.ensureStudentEnrolled(courseId, studentId);
    const outcome = await questionBankRepository.deleteQuestionOwnedByStudent(
      courseId,
      questionId,
      studentId
    );
    if (!outcome.found) {
      throw new AppError('Question not found', 404);
    }
    if (!outcome.owned) {
      throw new AppError(
        'Access denied. You can only delete questions you uploaded.',
        403
      );
    }
    return true;
  },

  async previewTxtUpload(
    courseId: number,
    studentId: number,
    file: File,
    defaultTopic?: string | null,
    moduleId?: number | null
  ) {
    await this.ensureStudentEnrolled(courseId, studentId);
    const subjectMod = await this.resolveCourseSubject(courseId, moduleId);
    const effectiveDefaultTopic =
      defaultTopic?.trim() ||
      (subjectMod ? subjectMod.title.slice(0, 100) : null);

    const { text, fileName } = await validateAndReadTxtFile(file);
    const parsed = parseAndValidateQuestionTxt(text, effectiveDefaultTopic);

    const hashes = parsed.map((q) => computeQuestionHash(q.question_text));
    const existingHashes = await questionBankRepository.findDuplicateHashes(
      courseId,
      hashes
    );

    const questionsWithDupFlag: ParsedQuestionDraft[] = parsed.map((q, idx) => ({
      ...q,
      is_duplicate: existingHashes.has(hashes[idx]),
    }));

    const duplicateNumbers = questionsWithDupFlag
      .filter((q) => q.is_duplicate)
      .map((q) => q.question_number);

    return {
      courseId,
      moduleId: subjectMod ? subjectMod.id : null,
      subjectTitle: subjectMod ? subjectMod.title : null,
      originalFileName: fileName,
      suggestedTitle:
        fileName.replace(/\.txt$/i, '').replace(/[_-]+/g, ' ').trim() ||
        'Question Set',
      hasDuplicates: duplicateNumbers.length > 0,
      duplicateNumbers,
      questions: questionsWithDupFlag,
    };
  },

  async saveUploadedQuestions(
    studentId: number,
    payload: {
      courseId: number;
      moduleId?: number | null;
      title?: string;
      originalFileName?: string;
      topic?: string | null;
      questions: Array<{
        question_text: string;
        option_a: string;
        option_b: string;
        option_c: string;
        option_d: string;
        correct_option: QuestionOption;
        explanation: string;
        topic?: string | null;
      }>;
    }
  ) {
    const course = await this.ensureStudentEnrolled(payload.courseId, studentId);
    const subjectMod = await this.resolveCourseSubject(
      payload.courseId,
      payload.moduleId
    );

    if (payload.questions.length !== 4) {
      throw new AppError(
        'Exactly 4 questions must be present in each uploaded set.',
        400
      );
    }

    // Re-check intra-set duplicates and course-level duplicates
    const seen = new Set<string>();
    const hashes: string[] = [];
    for (let idx = 0; idx < payload.questions.length; idx += 1) {
      const q = payload.questions[idx];
      const hash = computeQuestionHash(q.question_text);
      if (seen.has(hash)) {
        throw new AppError(
          `Question ${idx + 1} is duplicated inside the same set.`,
          400
        );
      }
      seen.add(hash);
      hashes.push(hash);
    }

    const existing = await questionBankRepository.findDuplicateHashes(
      payload.courseId,
      hashes
    );
    const dupIdx = hashes
      .map((h, i) => (existing.has(h) ? i + 1 : null))
      .filter((n): n is number => n !== null);

    if (dupIdx.length > 0) {
      throw new AppError(
        `Duplicate question(s) already exist in this course Question Bank (Question ${dupIdx.join(', ')}).`,
        409
      );
    }

    const cleanTopic =
      payload.topic?.trim() ||
      (subjectMod ? subjectMod.title.slice(0, 100) : null);
    const prepared = payload.questions.map((q) => ({
      question_text: q.question_text.trim(),
      option_a: q.option_a.trim(),
      option_b: q.option_b.trim(),
      option_c: q.option_c.trim(),
      option_d: q.option_d.trim(),
      correct_option: q.correct_option,
      explanation: q.explanation.trim(),
      topic: q.topic?.trim() || cleanTopic,
    }));

    const title =
      payload.title?.trim() ||
      (payload.originalFileName
        ? payload.originalFileName.replace(/\.txt$/i, '').replace(/[_-]+/g, ' ').trim()
        : '') ||
      `${course.course_code} Question Set`;

    const saved = await questionBankRepository.createQuestionSetWithQuestions({
      courseId: payload.courseId,
      moduleId: subjectMod ? subjectMod.id : null,
      uploadedBy: studentId,
      title: title.slice(0, 200),
      originalFileName: (payload.originalFileName || 'questions.txt').slice(0, 255),
      questions: prepared,
    });

    await notificationRepository.createForCourseStudents(payload.courseId, {
      title: `New Questions Added: ${subjectMod ? subjectMod.title : course.course_code}`,
      message: `4 new collaborative MCQs ("${saved.questionSet.title}") were added to ${course.title}${
        subjectMod ? ` — ${subjectMod.title}` : ''
      }.`,
      type: 'question_bank',
      reference_id: payload.courseId,
      reference_type: 'course',
    });

    return saved;
  },

  async startGeneratedQuiz(
    studentId: number,
    options: {
      courseId: number;
      moduleId?: number | null;
      mode: QbQuizMode;
      questionCount?: number;
      questionSetId?: number;
      topic?: string | null;
    }
  ) {
    const course = await this.ensureStudentEnrolled(options.courseId, studentId);
    const subjectMod = await this.resolveCourseSubject(
      options.courseId,
      options.moduleId
    );

    let effectiveSetId: number | null = options.questionSetId ?? null;
    if (options.mode === 'quick' && !effectiveSetId) {
      effectiveSetId = await questionBankRepository.getLatestQuestionSetId(
        options.courseId,
        subjectMod?.id ?? null
      );
      if (!effectiveSetId) {
        throw new AppError(
          'No uploaded 4-question sets are available for this selection yet.',
          400
        );
      }
    }

    const requestedLimit =
      options.mode === 'quick'
        ? 4
        : Math.min(50, Math.max(1, options.questionCount ?? (options.mode === 'random' ? 5 : 4)));

    const questions = await questionBankRepository.selectQuestionsForQuiz({
      courseId: options.courseId,
      moduleId: subjectMod?.id ?? null,
      mode: options.mode,
      limit: requestedLimit,
      questionSetId: effectiveSetId ?? undefined,
      topic: options.topic,
    });

    if (questions.length === 0) {
      throw new AppError(
        'No questions found matching the selected subject/quiz criteria in this course.',
        400
      );
    }

    const attempt = await questionBankRepository.createQuizAttemptWithQuestions({
      studentId,
      courseId: options.courseId,
      moduleId: subjectMod?.id ?? null,
      questionSetId: options.mode === 'quick' ? effectiveSetId : null,
      mode: options.mode,
      questionIds: questions.map((q) => q.id),
    });

    return {
      course: {
        id: course.id,
        title: course.title,
        course_code: course.course_code,
      },
      attempt,
      questions,
    };
  },

  async getActiveQuizAttempt(attemptId: number, studentId: number) {
    const attempt = await questionBankRepository.getAttemptById(attemptId);
    if (!attempt) {
      throw new AppError('Quiz attempt not found', 404);
    }
    if (attempt.student_id !== studentId) {
      throw new AppError('Access denied', 403);
    }
    await this.ensureStudentEnrolled(attempt.course_id, studentId);

    const questions =
      attempt.status === 'in_progress'
        ? await questionBankRepository.getAttemptQuestions(attemptId)
        : [];
    return { attempt, questions };
  },

  async checkPracticeAnswer(
    attemptId: number,
    studentId: number,
    questionId: number,
    selectedOption: QuestionOption
  ) {
    const attempt = await questionBankRepository.getAttemptById(attemptId);
    if (!attempt) {
      throw new AppError('Quiz attempt not found', 404);
    }
    if (attempt.student_id !== studentId) {
      throw new AppError('Access denied', 403);
    }
    if (attempt.quiz_mode !== 'practice') {
      throw new AppError(
        'Immediate answer checking is only allowed in Practice Quiz mode.',
        403
      );
    }

    const feedback = await questionBankRepository.getPracticeSingleQuestionFeedback(
      attemptId,
      questionId
    );
    if (!feedback) {
      throw new AppError('Question does not belong to this quiz attempt', 404);
    }

    return {
      question_id: questionId,
      selected_option: selectedOption,
      correct_option: feedback.correct_option,
      is_correct: selectedOption === feedback.correct_option,
      explanation: feedback.explanation,
    };
  },

  async submitQuizAttempt(
    attemptId: number,
    studentId: number,
    payload: {
      answers: Array<{
        questionId: number;
        selectedOption?: QuestionOption | null;
      }>;
      timeTaken?: number;
    }
  ) {
    const existing = await questionBankRepository.getAttemptById(attemptId);
    if (!existing) {
      throw new AppError('Quiz attempt not found', 404);
    }
    if (existing.student_id !== studentId) {
      throw new AppError('Access denied', 403);
    }
    await this.ensureStudentEnrolled(existing.course_id, studentId);

    if (existing.status === 'completed') {
      throw new AppError('This quiz attempt has already been submitted.', 409);
    }

    return questionBankRepository.submitQuizAttempt({
      attemptId,
      answers: payload.answers,
      timeTaken: payload.timeTaken,
    });
  },

  async getQuizAttemptResult(attemptId: number, studentId: number) {
    const attempt = await questionBankRepository.getAttemptById(attemptId);
    if (!attempt) {
      throw new AppError('Quiz attempt not found', 404);
    }
    if (attempt.student_id !== studentId) {
      throw new AppError('Access denied', 403);
    }
    if (attempt.status !== 'completed') {
      throw new AppError(
        'Cannot view answers before submitting the quiz.',
        403
      );
    }

    const reviews = await questionBankRepository.getAttemptReview(attemptId);
    return { attempt, reviews };
  },

  async getStudentQuizAttempts(studentId: number, courseId?: number) {
    if (courseId) {
      await this.ensureStudentEnrolled(courseId, studentId);
    }
    return questionBankRepository.getStudentAttempts(studentId, courseId);
  },
};
