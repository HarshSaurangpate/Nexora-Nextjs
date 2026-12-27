import { AppError } from '@/lib/api/error-handler';
import { withTransaction } from '@/lib/db/transaction';
import { courseRepository } from '@/features/courses/course.repository';
import {
  JwtUserPayload,
  QuestionDifficulty,
  QuestionOption,
} from '@/types';
import { quizRepository } from './quiz.repository';

export const quizService = {
  async getQuizzes(user: Pick<JwtUserPayload, 'id' | 'role'>) {
    if (user.role === 'teacher') {
      return quizRepository.findByTeacher(user.id);
    }
    return quizRepository.findByStudent(user.id);
  },

  async getQuizById(id: number, user: Pick<JwtUserPayload, 'id' | 'role'>) {
    const quiz = await quizRepository.findById(id);
    if (!quiz) throw new AppError('Quiz not found', 404);

    const isAssignedTeacher =
      user.role === 'teacher' &&
      (quiz.teacher_id === user.id ||
        (await courseRepository.isTeacherAssigned(quiz.course_id, user.id)));

    if (user.role === 'teacher' && !isAssignedTeacher) {
      throw new AppError('Access denied', 403);
    }

    if (user.role === 'student') {
      const isEnrolled = await courseRepository.isEnrolled(
        quiz.course_id,
        user.id
      );
      if (!isEnrolled || !quiz.is_published) {
        throw new AppError('Access denied', 403);
      }
    }

    const includeAnswers = isAssignedTeacher;
    const questions = await quizRepository.getQuizQuestions(id, includeAnswers);
    return { ...quiz, questions };
  },

  async createQuiz(
    data: {
      course_id: number;
      title: string;
      description?: string | null;
      duration_minutes: number;
      max_marks: number;
      passing_marks: number;
      start_time?: string | null;
      end_time?: string | null;
      is_published?: boolean;
      show_results?: boolean;
    },
    teacherId: number
  ) {
    const course = await courseRepository.findById(data.course_id);
    if (!course) throw new AppError('Course not found', 404);
    if (!(await courseRepository.isTeacherAssigned(data.course_id, teacherId))) {
      throw new AppError('Access denied', 403);
    }
    if (data.passing_marks > data.max_marks) {
      throw new AppError('Passing marks cannot exceed max marks', 400);
    }
    return quizRepository.create(data);
  },

  async updateQuiz(
    id: number,
    data: Partial<{
      title: string;
      description: string | null;
      duration_minutes: number;
      max_marks: number;
      passing_marks: number;
      start_time: string | null;
      end_time: string | null;
      is_published: boolean;
      show_results: boolean;
    }>,
    teacherId: number
  ) {
    const quiz = await quizRepository.findById(id);
    if (!quiz) throw new AppError('Quiz not found', 404);
    if (
      quiz.teacher_id !== teacherId &&
      !(await courseRepository.isTeacherAssigned(quiz.course_id, teacherId))
    ) {
      throw new AppError('Access denied', 403);
    }

    const maxMarks =
      data.max_marks !== undefined ? data.max_marks : quiz.max_marks;
    const passingMarks =
      data.passing_marks !== undefined
        ? data.passing_marks
        : quiz.passing_marks;
    if (passingMarks > maxMarks) {
      throw new AppError('Passing marks cannot exceed max marks', 400);
    }
    return quizRepository.update(id, data);
  },

  async deleteQuiz(id: number, teacherId: number) {
    const quiz = await quizRepository.findById(id);
    if (!quiz) throw new AppError('Quiz not found', 404);
    if (
      quiz.teacher_id !== teacherId &&
      !(await courseRepository.isTeacherAssigned(quiz.course_id, teacherId))
    ) {
      throw new AppError('Access denied', 403);
    }
    return quizRepository.delete(id);
  },

  async addQuestionsToQuiz(
    quizId: number,
    questionIds: number[],
    teacherId: number,
    marks = 1
  ) {
    const quiz = await quizRepository.findById(quizId);
    if (!quiz) throw new AppError('Quiz not found', 404);
    if (
      quiz.teacher_id !== teacherId &&
      !(await courseRepository.isTeacherAssigned(quiz.course_id, teacherId))
    ) {
      throw new AppError('Access denied', 403);
    }
    await quizRepository.addQuestionsToQuiz(quizId, questionIds, marks);
    return quizRepository.getQuizQuestions(quizId, true);
  },

  async removeQuestionFromQuiz(
    quizId: number,
    questionId: number,
    teacherId: number
  ) {
    const quiz = await quizRepository.findById(quizId);
    if (!quiz) throw new AppError('Quiz not found', 404);
    if (
      quiz.teacher_id !== teacherId &&
      !(await courseRepository.isTeacherAssigned(quiz.course_id, teacherId))
    ) {
      throw new AppError('Access denied', 403);
    }
    return quizRepository.removeQuestionFromQuiz(quizId, questionId);
  },

  async getQuestions(
    user: Pick<JwtUserPayload, 'id'>,
    filters: { course_id?: string; difficulty?: string; topic?: string } = {}
  ) {
    return quizRepository.findQuestionsByTeacher(user.id, filters);
  },

  async getQuestionsByCourse(courseId: number, teacherId: number) {
    const course = await courseRepository.findById(courseId);
    if (!course) throw new AppError('Course not found', 404);
    if (!(await courseRepository.isTeacherAssigned(courseId, teacherId))) {
      throw new AppError('Access denied', 403);
    }
    return quizRepository.findQuestionsByCourse(courseId);
  },

  async createQuestion(
    data: {
      course_id: number;
      question_text: string;
      option_a: string;
      option_b: string;
      option_c?: string | null;
      option_d?: string | null;
      correct_answer: QuestionOption;
      difficulty?: QuestionDifficulty;
      topic?: string | null;
      explanation?: string | null;
    },
    teacherId: number
  ) {
    const course = await courseRepository.findById(data.course_id);
    if (!course) throw new AppError('Course not found', 404);
    if (!(await courseRepository.isTeacherAssigned(data.course_id, teacherId))) {
      throw new AppError('Access denied', 403);
    }
    return quizRepository.createQuestion(data);
  },

  async updateQuestion(
    id: number,
    data: Partial<{
      course_id: number;
      question_text: string;
      option_a: string;
      option_b: string;
      option_c: string | null;
      option_d: string | null;
      correct_answer: QuestionOption;
      difficulty: QuestionDifficulty;
      topic: string | null;
      explanation: string | null;
    }>,
    teacherId: number
  ) {
    const question = await quizRepository.findQuestionById(id);
    if (!question) throw new AppError('Question not found', 404);
    if (
      question.teacher_id !== teacherId &&
      !(await courseRepository.isTeacherAssigned(question.course_id, teacherId))
    ) {
      throw new AppError('Access denied', 403);
    }
    if (data.course_id !== undefined && data.course_id !== question.course_id) {
      const targetCourse = await courseRepository.findById(data.course_id);
      if (!targetCourse) throw new AppError('Course not found', 404);
      if (
        !(await courseRepository.isTeacherAssigned(data.course_id, teacherId))
      ) {
        throw new AppError('Access denied', 403);
      }
    }
    return quizRepository.updateQuestion(id, data);
  },

  async deleteQuestion(id: number, teacherId: number) {
    const question = await quizRepository.findQuestionById(id);
    if (!question) throw new AppError('Question not found', 404);
    if (
      question.teacher_id !== teacherId &&
      !(await courseRepository.isTeacherAssigned(question.course_id, teacherId))
    ) {
      throw new AppError('Access denied', 403);
    }
    return quizRepository.deleteQuestion(id);
  },

  async startQuiz(quizId: number, studentId: number) {
    const quiz = await quizRepository.findById(quizId);
    if (!quiz) throw new AppError('Quiz not found', 404);
    if (!quiz.is_published) {
      throw new AppError('Quiz is not published yet', 400);
    }

    const isEnrolled = await courseRepository.isEnrolled(
      quiz.course_id,
      studentId
    );
    if (!isEnrolled) {
      throw new AppError('Not enrolled in this course', 403);
    }

    const now = new Date();
    if (quiz.start_time && now < new Date(quiz.start_time)) {
      throw new AppError('Quiz has not started yet', 400);
    }

    const existingAttempt = await quizRepository.getAttempt(quizId, studentId);
    if (existingAttempt) {
      if (existingAttempt.is_completed) {
        throw new AppError('Quiz already completed', 409);
      }
      const questions = await quizRepository.getQuizQuestions(quizId, false);
      return { attempt: existingAttempt, questions, quiz };
    }

    if (quiz.end_time && now > new Date(quiz.end_time)) {
      throw new AppError('Quiz deadline has passed', 400);
    }

    const attempt = await quizRepository.createAttempt(quizId, studentId);
    const questions = await quizRepository.getQuizQuestions(quizId, false);
    return { attempt, questions, quiz };
  },

  async submitQuiz(
    quizId: number,
    studentId: number,
    answers: Array<{ question_id: number; selected_answer?: QuestionOption | null }>
  ) {
    const quiz = await quizRepository.findById(quizId);
    if (!quiz) throw new AppError('Quiz not found', 404);

    const attempt = await quizRepository.getAttempt(quizId, studentId);
    if (!attempt) {
      throw new AppError('No quiz attempt found. Start the quiz first.', 400);
    }
    if (attempt.is_completed) {
      throw new AppError('Quiz already submitted', 409);
    }

    // Strict backend grading inside a MySQL transaction
    const questions = await quizRepository.getQuizQuestions(quizId, true);
    const submittedMap = new Map<number, QuestionOption | null>(
      (answers || []).map((a) => [
        Number(a.question_id),
        a.selected_answer ?? null,
      ])
    );

    const totalMarks = await withTransaction(async (client) => {
      let score = 0;
      const questionIds: number[] = [];
      const selectedAnswers: (string | null)[] = [];
      const correctnessFlags: boolean[] = [];

      for (const question of questions) {
        const selectedAnswer = submittedMap.get(question.id) ?? null;
        const isCorrect =
          selectedAnswer !== null && selectedAnswer === question.correct_answer;
        if (isCorrect) {
          score += question.marks || 1;
        }
        questionIds.push(question.id);
        selectedAnswers.push(selectedAnswer);
        correctnessFlags.push(isCorrect);
      }

      if (questionIds.length > 0) {
        await client.query(
          `INSERT INTO quiz_answers (attempt_id, question_id, selected_answer, is_correct)
           SELECT $1, t.question_id, t.selected_answer, t.is_correct
           FROM UNNEST($2::int[], $3::text[], $4::boolean[]) AS t(question_id, selected_answer, is_correct)
           ON CONFLICT (attempt_id, question_id)
           DO UPDATE SET selected_answer = EXCLUDED.selected_answer, is_correct = EXCLUDED.is_correct`,
          [attempt.id, questionIds, selectedAnswers, correctnessFlags]
        );
      }

      await client.query(
        'UPDATE quiz_attempts SET is_completed = TRUE, completed_at = NOW(), total_marks = $1 WHERE id = $2',
        [score, attempt.id]
      );

      return score;
    });

    return {
      total_marks: totalMarks,
      max_marks: quiz.max_marks,
      passing_marks: quiz.passing_marks,
      passed: totalMarks >= quiz.passing_marks,
      show_results: Boolean(quiz.show_results),
    };
  },

  async getQuizResults(
    quizId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>
  ) {
    const quiz = await quizRepository.findById(quizId);
    if (!quiz) throw new AppError('Quiz not found', 404);

    if (user.role === 'teacher') {
      if (
        quiz.teacher_id !== user.id &&
        !(await courseRepository.isTeacherAssigned(quiz.course_id, user.id))
      ) {
        throw new AppError('Access denied', 403);
      }
      const results = await quizRepository.getQuizResults(quizId);
      return { quiz, results };
    }

    if (!quiz.show_results) {
      throw new AppError('Results are hidden by the instructor', 403);
    }
    const attempt = await quizRepository.getAttempt(quizId, user.id);
    if (!attempt || !attempt.is_completed) {
      throw new AppError('No completed attempt found', 404);
    }
    const answers = await quizRepository.getAttemptAnswers(attempt.id);
    return { attempt, answers, quiz };
  },
};
