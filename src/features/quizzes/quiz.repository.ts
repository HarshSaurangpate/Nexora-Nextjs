import { execute, queryOne, queryRows } from '@/lib/db/pool';
import { ensureCourseStandardsSchema } from '@/features/courses/course.schema';
import {
  Question,
  QuestionDifficulty,
  QuestionOption,
  Quiz,
  QuizAnswer,
  QuizAttempt,
} from '@/types';

export const quizRepository = {
  async findByTeacher(teacherId: number): Promise<Quiz[]> {
    await ensureCourseStandardsSchema();
    return queryRows<Quiz>(
      `SELECT q.*, c.title AS course_title,
        (SELECT COUNT(*)::int FROM quiz_questions WHERE quiz_id = q.id) AS question_count,
        (SELECT COUNT(*)::int FROM quiz_attempts WHERE quiz_id = q.id AND is_completed = TRUE) AS attempt_count
       FROM quizzes q
       JOIN courses c ON q.course_id = c.id
       WHERE (c.teacher_id = $1 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $1))
       ORDER BY q.created_at DESC`,
      [teacherId]
    );
  },

  async findByStudent(studentId: number): Promise<Quiz[]> {
    return queryRows<Quiz>(
      `SELECT q.*, c.title AS course_title,
        (SELECT COUNT(*)::int FROM quiz_questions WHERE quiz_id = q.id) AS question_count,
        qa.id AS attempt_id, qa.is_completed, qa.total_marks AS obtained_marks, qa.completed_at
       FROM quizzes q
       JOIN courses c ON q.course_id = c.id
       JOIN course_enrollments ce ON ce.course_id = c.id AND ce.student_id = $1
       LEFT JOIN quiz_attempts qa ON qa.quiz_id = q.id AND qa.student_id = $1
       WHERE q.is_published = TRUE
       ORDER BY q.end_time ASC, q.created_at DESC`,
      [studentId]
    );
  },

  async findById(id: number): Promise<Quiz | null> {
    return queryOne<Quiz>(
      `SELECT q.*, c.title AS course_title, c.teacher_id
       FROM quizzes q
       JOIN courses c ON q.course_id = c.id
       WHERE q.id = $1`,
      [id]
    );
  },

  async create(data: {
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
  }): Promise<Quiz> {
    const inserted = await queryOne<{ id: number }>(
      `INSERT INTO quizzes (course_id, title, description, duration_minutes, max_marks, passing_marks, start_time, end_time, is_published, show_results)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id`,
      [
        data.course_id,
        data.title,
        data.description || null,
        data.duration_minutes,
        data.max_marks,
        data.passing_marks,
        data.start_time ? new Date(data.start_time) : null,
        data.end_time ? new Date(data.end_time) : null,
        Boolean(data.is_published),
        data.show_results !== false,
      ]
    );
    return (await this.findById(Number(inserted!.id)))!;
  },

  async update(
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
    }>
  ): Promise<Quiz | null> {
    const fields: string[] = [];
    const values: unknown[] = [];
    const allowedFields = [
      'title',
      'description',
      'duration_minutes',
      'max_marks',
      'passing_marks',
      'start_time',
      'end_time',
      'is_published',
      'show_results',
    ] as const;

    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        if (field === 'is_published' || field === 'show_results') {
          values.push(Boolean(data[field]));
        } else if (field === 'start_time' || field === 'end_time') {
          values.push(data[field] ? new Date(data[field] as string) : null);
        } else {
          values.push(data[field] === '' ? null : data[field]);
        }
        fields.push(`${field} = $${values.length}`);
      }
    }
    if (fields.length === 0) return this.findById(id);

    fields.push('updated_at = NOW()');
    values.push(id);
    await execute(
      `UPDATE quizzes SET ${fields.join(', ')} WHERE id = $${values.length}`,
      values
    );
    return this.findById(id);
  },

  async delete(id: number): Promise<boolean> {
    const result = await execute('DELETE FROM quizzes WHERE id = $1', [id]);
    return result.rowCount > 0;
  },

  async findQuestionById(id: number): Promise<Question | null> {
    return queryOne<Question>(
      `SELECT q.*, c.title AS course_title, c.teacher_id
       FROM questions q
       JOIN courses c ON q.course_id = c.id
       WHERE q.id = $1`,
      [id]
    );
  },

  async findQuestionsByTeacher(
    teacherId: number,
    filters: { course_id?: string; difficulty?: string; topic?: string } = {}
  ): Promise<Question[]> {
    await ensureCourseStandardsSchema();
    let query = `
      SELECT q.*, c.title AS course_title
      FROM questions q
      JOIN courses c ON q.course_id = c.id
      WHERE (c.teacher_id = $1 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $1))
    `;
    const params: unknown[] = [teacherId];
    if (filters.course_id) {
      params.push(parseInt(filters.course_id, 10));
      query += ` AND q.course_id = $${params.length}`;
    }
    if (filters.difficulty) {
      params.push(filters.difficulty);
      query += ` AND q.difficulty = $${params.length}`;
    }
    if (filters.topic) {
      params.push(`%${filters.topic}%`);
      query += ` AND q.topic ILIKE $${params.length}`;
    }
    query += ' ORDER BY q.created_at DESC';
    return queryRows<Question>(query, params);
  },

  async findQuestionsByCourse(courseId: number): Promise<Question[]> {
    return queryRows<Question>(
      'SELECT * FROM questions WHERE course_id = $1 ORDER BY topic, difficulty',
      [courseId]
    );
  },

  async createQuestion(data: {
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
  }): Promise<Question> {
    const inserted = await queryOne<{ id: number }>(
      `INSERT INTO questions (course_id, question_text, option_a, option_b, option_c, option_d, correct_answer, difficulty, topic, explanation)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id`,
      [
        data.course_id,
        data.question_text,
        data.option_a,
        data.option_b,
        data.option_c || null,
        data.option_d || null,
        data.correct_answer,
        data.difficulty || 'medium',
        data.topic || null,
        data.explanation || null,
      ]
    );
    return (await this.findQuestionById(Number(inserted!.id)))!;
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
    }>
  ): Promise<Question | null> {
    const fields: string[] = [];
    const values: unknown[] = [];
    const allowedFields = [
      'course_id',
      'question_text',
      'option_a',
      'option_b',
      'option_c',
      'option_d',
      'correct_answer',
      'difficulty',
      'topic',
      'explanation',
    ] as const;

    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        values.push(data[field] === '' ? null : data[field]);
        fields.push(`${field} = $${values.length}`);
      }
    }
    if (fields.length === 0) return this.findQuestionById(id);

    fields.push('updated_at = NOW()');
    values.push(id);
    await execute(
      `UPDATE questions SET ${fields.join(', ')} WHERE id = $${values.length}`,
      values
    );
    return this.findQuestionById(id);
  },

  async deleteQuestion(id: number): Promise<boolean> {
    const result = await execute('DELETE FROM questions WHERE id = $1', [id]);
    return result.rowCount > 0;
  },

  async getQuizQuestions(
    quizId: number,
    includeAnswers = false
  ): Promise<Question[]> {
    const selectFields = includeAnswers
      ? 'q.*, qq.marks, qq.question_order'
      : 'q.id, q.course_id, q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, q.difficulty, q.topic, qq.marks, qq.question_order';

    return queryRows<Question>(
      `SELECT ${selectFields}
       FROM quiz_questions qq
       JOIN questions q ON qq.question_id = q.id
       WHERE qq.quiz_id = $1
       ORDER BY qq.question_order ASC`,
      [quizId]
    );
  },

  async addQuestionsToQuiz(
    quizId: number,
    questionIds: number[],
    marks = 1
  ): Promise<void> {
    const existing = await queryOne<{ max_order: number }>(
      'SELECT COALESCE(MAX(question_order), 0)::int AS max_order FROM quiz_questions WHERE quiz_id = $1',
      [quizId]
    );
    let order = Number(existing?.max_order ?? 0);

    for (const qId of questionIds) {
      order++;
      await execute(
        `INSERT INTO quiz_questions (quiz_id, question_id, marks, question_order)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (quiz_id, question_id) DO NOTHING`,
        [quizId, qId, marks, order]
      );
    }
  },

  async removeQuestionFromQuiz(
    quizId: number,
    questionId: number
  ): Promise<boolean> {
    const result = await execute(
      'DELETE FROM quiz_questions WHERE quiz_id = $1 AND question_id = $2',
      [quizId, questionId]
    );
    return result.rowCount > 0;
  },

  async getAttempt(
    quizId: number,
    studentId: number
  ): Promise<QuizAttempt | null> {
    return queryOne<QuizAttempt>(
      'SELECT * FROM quiz_attempts WHERE quiz_id = $1 AND student_id = $2',
      [quizId, studentId]
    );
  },

  async createAttempt(quizId: number, studentId: number): Promise<QuizAttempt> {
    const inserted = await queryOne<QuizAttempt>(
      'INSERT INTO quiz_attempts (quiz_id, student_id) VALUES ($1, $2) RETURNING *',
      [quizId, studentId]
    );
    return inserted!;
  },

  async getAttemptAnswers(attemptId: number): Promise<QuizAnswer[]> {
    return queryRows<QuizAnswer>(
      `SELECT qa.*, q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, q.correct_answer, q.explanation, qq.marks
       FROM quiz_answers qa
       JOIN questions q ON qa.question_id = q.id
       JOIN quiz_questions qq ON qq.question_id = q.id AND qq.quiz_id = (SELECT quiz_id FROM quiz_attempts WHERE id = $1)
       WHERE qa.attempt_id = $1
       ORDER BY qq.question_order ASC`,
      [attemptId]
    );
  },

  async getQuizResults(quizId: number): Promise<QuizAttempt[]> {
    return queryRows<QuizAttempt>(
      `SELECT qa.*, u.full_name AS student_name, u.email AS student_email
       FROM quiz_attempts qa
       JOIN users u ON qa.student_id = u.id
       WHERE qa.quiz_id = $1 AND qa.is_completed = TRUE
       ORDER BY qa.total_marks DESC`,
      [quizId]
    );
  },
};
