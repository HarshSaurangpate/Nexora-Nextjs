import { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '@/lib/db/pool';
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
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT q.*, c.title as course_title,
        (SELECT COUNT(*) FROM quiz_questions WHERE quiz_id = q.id) as question_count,
        (SELECT COUNT(*) FROM quiz_attempts WHERE quiz_id = q.id AND is_completed = 1) as attempt_count
      FROM quizzes q
      JOIN courses c ON q.course_id = c.id
      WHERE (c.teacher_id = ? OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = ?))
      ORDER BY q.created_at DESC`,
      [teacherId, teacherId]
    );
    return rows as Quiz[];
  },

  async findByStudent(studentId: number): Promise<Quiz[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT q.*, c.title as course_title,
        (SELECT COUNT(*) FROM quiz_questions WHERE quiz_id = q.id) as question_count,
        qa.id as attempt_id, qa.is_completed, qa.total_marks as obtained_marks, qa.completed_at
      FROM quizzes q
      JOIN courses c ON q.course_id = c.id
      JOIN course_enrollments ce ON ce.course_id = c.id AND ce.student_id = ?
      LEFT JOIN quiz_attempts qa ON qa.quiz_id = q.id AND qa.student_id = ?
      WHERE q.is_published = 1
      ORDER BY q.end_time ASC, q.created_at DESC`,
      [studentId, studentId]
    );
    return rows as Quiz[];
  },

  async findById(id: number): Promise<Quiz | null> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT q.*, c.title as course_title, c.teacher_id
      FROM quizzes q
      JOIN courses c ON q.course_id = c.id
      WHERE q.id = ?`,
      [id]
    );
    return (rows[0] as Quiz | undefined) ?? null;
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
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO quizzes (course_id, title, description, duration_minutes, max_marks, passing_marks, start_time, end_time, is_published, show_results)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.course_id,
        data.title,
        data.description || null,
        data.duration_minutes,
        data.max_marks,
        data.passing_marks,
        data.start_time ? new Date(data.start_time) : null,
        data.end_time ? new Date(data.end_time) : null,
        data.is_published ? 1 : 0,
        data.show_results !== false ? 1 : 0,
      ]
    );
    return (await this.findById(result.insertId))!;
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
        fields.push(`${field} = ?`);
        if (field === 'is_published' || field === 'show_results') {
          values.push(data[field] ? 1 : 0);
        } else if (field === 'start_time' || field === 'end_time') {
          values.push(data[field] ? new Date(data[field] as string) : null);
        } else {
          values.push(data[field] === '' ? null : data[field]);
        }
      }
    }
    if (fields.length === 0) return this.findById(id);

    fields.push('updated_at = NOW()');
    values.push(id);
    await pool.query(
      `UPDATE quizzes SET ${fields.join(', ')} WHERE id = ?`,
      values
    );
    return this.findById(id);
  },

  async delete(id: number): Promise<boolean> {
    const [result] = await pool.query<ResultSetHeader>(
      'DELETE FROM quizzes WHERE id = ?',
      [id]
    );
    return result.affectedRows > 0;
  },

  async findQuestionById(id: number): Promise<Question | null> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT q.*, c.title as course_title, c.teacher_id
      FROM questions q
      JOIN courses c ON q.course_id = c.id
      WHERE q.id = ?`,
      [id]
    );
    return (rows[0] as Question | undefined) ?? null;
  },

  async findQuestionsByTeacher(
    teacherId: number,
    filters: { course_id?: string; difficulty?: string; topic?: string } = {}
  ): Promise<Question[]> {
    await ensureCourseStandardsSchema();
    let query = `
      SELECT q.*, c.title as course_title
      FROM questions q
      JOIN courses c ON q.course_id = c.id
      WHERE (c.teacher_id = ? OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = ?))
    `;
    const params: unknown[] = [teacherId, teacherId];
    if (filters.course_id) {
      query += ' AND q.course_id = ?';
      params.push(parseInt(filters.course_id, 10));
    }
    if (filters.difficulty) {
      query += ' AND q.difficulty = ?';
      params.push(filters.difficulty);
    }
    if (filters.topic) {
      query += ' AND q.topic LIKE ?';
      params.push(`%${filters.topic}%`);
    }
    query += ' ORDER BY q.created_at DESC';
    const [rows] = await pool.query<RowDataPacket[]>(query, params);
    return rows as Question[];
  },

  async findQuestionsByCourse(courseId: number): Promise<Question[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM questions WHERE course_id = ? ORDER BY topic, difficulty',
      [courseId]
    );
    return rows as Question[];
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
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO questions (course_id, question_text, option_a, option_b, option_c, option_d, correct_answer, difficulty, topic, explanation)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
    return (await this.findQuestionById(result.insertId))!;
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
        fields.push(`${field} = ?`);
        values.push(data[field] === '' ? null : data[field]);
      }
    }
    if (fields.length === 0) return this.findQuestionById(id);

    fields.push('updated_at = NOW()');
    values.push(id);
    await pool.query(
      `UPDATE questions SET ${fields.join(', ')} WHERE id = ?`,
      values
    );
    return this.findQuestionById(id);
  },

  async deleteQuestion(id: number): Promise<boolean> {
    const [result] = await pool.query<ResultSetHeader>(
      'DELETE FROM questions WHERE id = ?',
      [id]
    );
    return result.affectedRows > 0;
  },

  async getQuizQuestions(
    quizId: number,
    includeAnswers = false
  ): Promise<Question[]> {
    const selectFields = includeAnswers
      ? 'q.*, qq.marks, qq.question_order'
      : 'q.id, q.course_id, q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, q.difficulty, q.topic, qq.marks, qq.question_order';

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT ${selectFields}
      FROM quiz_questions qq
      JOIN questions q ON qq.question_id = q.id
      WHERE qq.quiz_id = ?
      ORDER BY qq.question_order ASC`,
      [quizId]
    );
    return rows as Question[];
  },

  async addQuestionsToQuiz(
    quizId: number,
    questionIds: number[],
    marks = 1
  ): Promise<void> {
    const [existing] = await pool.query<RowDataPacket[]>(
      'SELECT COALESCE(MAX(question_order), 0) as max_order FROM quiz_questions WHERE quiz_id = ?',
      [quizId]
    );
    let order = Number((existing[0] as { max_order: number })?.max_order ?? 0);

    for (const qId of questionIds) {
      order++;
      await pool.query(
        'INSERT IGNORE INTO quiz_questions (quiz_id, question_id, marks, question_order) VALUES (?, ?, ?, ?)',
        [quizId, qId, marks, order]
      );
    }
  },

  async removeQuestionFromQuiz(
    quizId: number,
    questionId: number
  ): Promise<boolean> {
    const [result] = await pool.query<ResultSetHeader>(
      'DELETE FROM quiz_questions WHERE quiz_id = ? AND question_id = ?',
      [quizId, questionId]
    );
    return result.affectedRows > 0;
  },

  async getAttempt(
    quizId: number,
    studentId: number
  ): Promise<QuizAttempt | null> {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM quiz_attempts WHERE quiz_id = ? AND student_id = ?',
      [quizId, studentId]
    );
    return (rows[0] as QuizAttempt | undefined) ?? null;
  },

  async createAttempt(quizId: number, studentId: number): Promise<QuizAttempt> {
    const [result] = await pool.query<ResultSetHeader>(
      'INSERT INTO quiz_attempts (quiz_id, student_id) VALUES (?, ?)',
      [quizId, studentId]
    );
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM quiz_attempts WHERE id = ?',
      [result.insertId]
    );
    return rows[0] as QuizAttempt;
  },

  async getAttemptAnswers(attemptId: number): Promise<QuizAnswer[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT qa.*, q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, q.correct_answer, q.explanation, qq.marks
      FROM quiz_answers qa
      JOIN questions q ON qa.question_id = q.id
      JOIN quiz_questions qq ON qq.question_id = q.id AND qq.quiz_id = (SELECT quiz_id FROM quiz_attempts WHERE id = ?)
      WHERE qa.attempt_id = ?
      ORDER BY qq.question_order ASC`,
      [attemptId, attemptId]
    );
    return rows as QuizAnswer[];
  },

  async getQuizResults(quizId: number): Promise<QuizAttempt[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT qa.*, u.full_name as student_name, u.email as student_email
      FROM quiz_attempts qa
      JOIN users u ON qa.student_id = u.id
      WHERE qa.quiz_id = ? AND qa.is_completed = 1
      ORDER BY qa.total_marks DESC`,
      [quizId]
    );
    return rows as QuizAttempt[];
  },
};
