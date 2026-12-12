import { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '@/lib/db/pool';
import { withTransaction } from '@/lib/db/transaction';
import {
  QbQuizAnswerReviewItem,
  QbQuizAttemptSummary,
  QbQuizMode,
  QbQuizQuestionItem,
  QuestionBankItem,
  QuestionBankStats,
  QuestionBankSubjectItem,
  QuestionOption,
  QuestionSetItem,
} from '@/types';
import { ensureQuestionBankSchema } from './question-bank.schema';
import { computeQuestionHash } from './txt-parser.service';

export interface QuestionBankListResult {
  questions: QuestionBankItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  stats: QuestionBankStats;
  topics: string[];
  questionSets: QuestionSetItem[];
  subjects?: QuestionBankSubjectItem[];
}

export const questionBankRepository = {
  async findDuplicateHashes(
    courseId: number,
    hashes: string[]
  ): Promise<Set<string>> {
    await ensureQuestionBankSchema();
    if (hashes.length === 0) return new Set();

    const placeholders = hashes.map(() => '?').join(', ');
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT question_hash FROM question_bank_questions WHERE course_id = ? AND question_hash IN (${placeholders})`,
      [courseId, ...hashes]
    );
    return new Set(rows.map((r) => String(r.question_hash)));
  },

  async createQuestionSetWithQuestions(data: {
    courseId: number;
    moduleId?: number | null;
    uploadedBy: number;
    title: string;
    originalFileName: string;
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
  }): Promise<{
    questionSet: QuestionSetItem;
    questions: QuestionBankItem[];
  }> {
    await ensureQuestionBankSchema();

    return withTransaction(async (connection) => {
      const moduleId = data.moduleId ?? null;
      const [setRes] = await connection.query<ResultSetHeader>(
        `INSERT INTO question_sets (course_id, module_id, uploaded_by, title, original_file_name, question_count, status)
         VALUES (?, ?, ?, ?, ?, ?, 'approved')`,
        [
          data.courseId,
          moduleId,
          data.uploadedBy,
          data.title,
          data.originalFileName,
          data.questions.length,
        ]
      );
      const setId = setRes.insertId;

      for (const q of data.questions) {
        const hash = computeQuestionHash(q.question_text);
        await connection.query(
          `INSERT INTO question_bank_questions
           (question_set_id, course_id, module_id, question_text, question_hash, option_a, option_b, option_c, option_d, correct_option, explanation, topic, created_by, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved')`,
          [
            setId,
            data.courseId,
            moduleId,
            q.question_text,
            hash,
            q.option_a,
            q.option_b,
            q.option_c,
            q.option_d,
            q.correct_option,
            q.explanation,
            q.topic || null,
            data.uploadedBy,
          ]
        );
      }

      const [setRows] = await connection.query<RowDataPacket[]>(
        `SELECT qs.*, u.full_name as uploader_name, cm.title as subject_title
         FROM question_sets qs
         JOIN users u ON qs.uploaded_by = u.id
         LEFT JOIN course_modules cm ON qs.module_id = cm.id
         WHERE qs.id = ?`,
        [setId]
      );

      // Explicitly omit correct_option & explanation from public/API browse representation
      const [qRows] = await connection.query<RowDataPacket[]>(
        `SELECT q.id, q.question_set_id, q.course_id, q.module_id, cm.title as subject_title,
                c.title as course_title, c.course_code,
                q.question_text, q.option_a, q.option_b, q.option_c, q.option_d,
                q.topic, q.created_by, u.full_name as uploader_name, q.status, q.created_at,
                0 as attempt_count
         FROM question_bank_questions q
         JOIN courses c ON q.course_id = c.id
         JOIN users u ON q.created_by = u.id
         LEFT JOIN course_modules cm ON q.module_id = cm.id
         WHERE q.question_set_id = ?
         ORDER BY q.id ASC`,
        [setId]
      );

      return {
        questionSet: setRows[0] as QuestionSetItem,
        questions: qRows as QuestionBankItem[],
      };
    });
  },

  async getCourseQuestions(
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
  ): Promise<QuestionBankListResult> {
    await ensureQuestionBankSchema();

    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(filters.limit) || 12));
    const offset = (page - 1) * limit;

    let where = `WHERE q.course_id = ? AND q.status = 'approved'`;
    const params: unknown[] = [courseId];

    if (filters.moduleId) {
      where += ' AND q.module_id = ?';
      params.push(filters.moduleId);
    }

    if (filters.filter === 'my') {
      where += ' AND q.created_by = ?';
      params.push(studentId);
    } else if (filters.filter === 'others') {
      where += ' AND q.created_by <> ?';
      params.push(studentId);
    }

    if (filters.topic && filters.topic.trim()) {
      where += ' AND q.topic = ?';
      params.push(filters.topic.trim());
    }

    if (filters.search && filters.search.trim()) {
      const term = `%${filters.search.trim()}%`;
      where +=
        ' AND (q.question_text LIKE ? OR q.option_a LIKE ? OR q.option_b LIKE ? OR q.option_c LIKE ? OR q.option_d LIKE ? OR q.topic LIKE ? OR cm.title LIKE ?)';
      params.push(term, term, term, term, term, term, term);
    }

    const [countRows] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) as total
       FROM question_bank_questions q
       LEFT JOIN course_modules cm ON q.module_id = cm.id
       ${where}`,
      params
    );
    const total = Number((countRows[0] as { total: number })?.total ?? 0);

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT q.id, q.question_set_id, q.course_id, q.module_id, cm.title as subject_title,
              c.title as course_title, c.course_code,
              q.question_text, q.option_a, q.option_b, q.option_c, q.option_d,
              q.topic, q.created_by, u.full_name as uploader_name, q.status, q.created_at,
              (SELECT COUNT(*) FROM qb_quiz_attempt_answers qaa WHERE qaa.question_id = q.id) as attempt_count
       FROM question_bank_questions q
       JOIN courses c ON q.course_id = c.id
       JOIN users u ON q.created_by = u.id
       LEFT JOIN course_modules cm ON q.module_id = cm.id
       ${where}
       ORDER BY q.created_at DESC, q.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const moduleFilterSql = filters.moduleId ? ' AND module_id = ?' : '';
    const statsParams: unknown[] = filters.moduleId
      ? [studentId, courseId, filters.moduleId]
      : [studentId, courseId];

    const [statsRows] = await pool.query<RowDataPacket[]>(
      `SELECT
        COUNT(*) as total_questions,
        COUNT(DISTINCT created_by) as total_contributors,
        SUM(CASE WHEN created_by = ? THEN 1 ELSE 0 END) as my_questions
       FROM question_bank_questions
       WHERE course_id = ? AND status = 'approved'${moduleFilterSql}`,
      statsParams
    );

    const setFilterSql = filters.moduleId ? ' AND qs.module_id = ?' : '';
    const setParams: unknown[] = filters.moduleId
      ? [courseId, filters.moduleId]
      : [courseId];

    const [setRows] = await pool.query<RowDataPacket[]>(
      `SELECT qs.*, u.full_name as uploader_name, cm.title as subject_title,
        (SELECT COUNT(*) FROM qb_quiz_attempts qa WHERE qa.question_set_id = qs.id AND qa.status = 'completed') as attempt_count
       FROM question_sets qs
       JOIN users u ON qs.uploaded_by = u.id
       LEFT JOIN course_modules cm ON qs.module_id = cm.id
       WHERE qs.course_id = ? AND qs.status = 'approved'${setFilterSql}
       ORDER BY qs.created_at DESC`,
      setParams
    );

    const topicParams: unknown[] = filters.moduleId
      ? [courseId, filters.moduleId]
      : [courseId];
    const [topicRows] = await pool.query<RowDataPacket[]>(
      `SELECT DISTINCT topic
       FROM question_bank_questions
       WHERE course_id = ? AND status = 'approved'${moduleFilterSql} AND topic IS NOT NULL AND topic <> ''
       ORDER BY topic ASC`,
      topicParams
    );

    const [subjectRows] = await pool.query<RowDataPacket[]>(
      `SELECT cm.id, cm.course_id, cm.module_number, cm.title, cm.duration_hours,
        (SELECT COUNT(*) FROM question_bank_questions q WHERE q.module_id = cm.id AND q.status = 'approved') as question_count
       FROM course_modules cm
       WHERE cm.course_id = ?
       ORDER BY cm.module_number ASC, cm.id ASC`,
      [courseId]
    );

    const statRow = (statsRows[0] || {}) as {
      total_questions?: number;
      total_contributors?: number;
      my_questions?: number;
    };

    const totalQuestions = Number(statRow.total_questions ?? 0);
    const setsList = setRows as QuestionSetItem[];

    return {
      questions: rows as QuestionBankItem[],
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      stats: {
        total_questions: totalQuestions,
        total_contributors: Number(statRow.total_contributors ?? 0),
        total_quizzes_available:
          setsList.length + (totalQuestions > 0 ? 2 : 0), // quick sets + practice + random modes
        my_questions: Number(statRow.my_questions ?? 0),
      },
      topics: topicRows.map((t) => String(t.topic)),
      questionSets: setsList,
      subjects: subjectRows as QuestionBankSubjectItem[],
    };
  },

  async getQuestionById(
    courseId: number,
    questionId: number
  ): Promise<QuestionBankItem | null> {
    await ensureQuestionBankSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT q.id, q.question_set_id, q.course_id, c.title as course_title, c.course_code,
              q.question_text, q.option_a, q.option_b, q.option_c, q.option_d,
              q.topic, q.created_by, u.full_name as uploader_name, q.status, q.created_at,
              (SELECT COUNT(*) FROM qb_quiz_attempt_answers qaa WHERE qaa.question_id = q.id) as attempt_count
       FROM question_bank_questions q
       JOIN courses c ON q.course_id = c.id
       JOIN users u ON q.created_by = u.id
       WHERE q.course_id = ? AND q.id = ? AND q.status = 'approved'`,
      [courseId, questionId]
    );
    return (rows[0] as QuestionBankItem | undefined) ?? null;
  },

  async deleteQuestionOwnedByStudent(
    courseId: number,
    questionId: number,
    studentId: number
  ): Promise<{ deleted: boolean; found: boolean; owned: boolean }> {
    await ensureQuestionBankSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT id, created_by, question_set_id FROM question_bank_questions WHERE id = ? AND course_id = ?',
      [questionId, courseId]
    );
    const existing = rows[0] as
      | { id: number; created_by: number; question_set_id: number }
      | undefined;

    if (!existing) {
      return { deleted: false, found: false, owned: false };
    }
    if (existing.created_by !== studentId) {
      return { deleted: false, found: true, owned: false };
    }

    await withTransaction(async (connection) => {
      await connection.query('DELETE FROM question_bank_questions WHERE id = ?', [
        questionId,
      ]);
      const [remRows] = await connection.query<RowDataPacket[]>(
        'SELECT COUNT(*) as cnt FROM question_bank_questions WHERE question_set_id = ?',
        [existing.question_set_id]
      );
      const remaining = Number((remRows[0] as { cnt: number })?.cnt ?? 0);
      if (remaining === 0) {
        await connection.query('DELETE FROM question_sets WHERE id = ?', [
          existing.question_set_id,
        ]);
      } else {
        await connection.query(
          'UPDATE question_sets SET question_count = ? WHERE id = ?',
          [remaining, existing.question_set_id]
        );
      }
    });

    return { deleted: true, found: true, owned: true };
  },

  async selectQuestionsForQuiz(options: {
    courseId: number;
    moduleId?: number | null;
    mode: QbQuizMode;
    limit: number;
    questionSetId?: number;
    topic?: string | null;
  }): Promise<QbQuizQuestionItem[]> {
    await ensureQuestionBankSchema();

    let where = `WHERE q.course_id = ? AND q.status = 'approved'`;
    const params: unknown[] = [options.courseId];

    if (options.moduleId) {
      where += ' AND q.module_id = ?';
      params.push(options.moduleId);
    }

    if (options.mode === 'quick' && options.questionSetId) {
      where += ' AND q.question_set_id = ?';
      params.push(options.questionSetId);
    }

    if (options.topic && options.topic.trim()) {
      where += ' AND q.topic = ?';
      params.push(options.topic.trim());
    }

    const orderBy =
      options.mode === 'random'
        ? 'ORDER BY RAND()'
        : options.mode === 'quick'
        ? 'ORDER BY q.id ASC'
        : 'ORDER BY q.created_at DESC, q.id ASC';

    const limitClause = options.mode === 'quick' && options.questionSetId ? '' : 'LIMIT ?';
    if (limitClause) {
      params.push(options.limit);
    }

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT q.id, q.question_set_id, q.course_id, q.module_id, cm.title as subject_title,
              q.question_text, q.option_a, q.option_b, q.option_c, q.option_d,
              q.topic, u.full_name as uploader_name
       FROM question_bank_questions q
       JOIN users u ON q.created_by = u.id
       LEFT JOIN course_modules cm ON q.module_id = cm.id
       ${where}
       ${orderBy}
       ${limitClause}`,
      params
    );

    return (rows as Omit<QbQuizQuestionItem, 'question_order'>[]).map((r, idx) => ({
      ...r,
      question_order: idx + 1,
    }));
  },

  async getLatestQuestionSetId(
    courseId: number,
    moduleId?: number | null
  ): Promise<number | null> {
    await ensureQuestionBankSchema();
    const modClause = moduleId ? ' AND module_id = ?' : '';
    const params = moduleId ? [courseId, moduleId] : [courseId];
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id FROM question_sets WHERE course_id = ? AND status = 'approved'${modClause} ORDER BY created_at DESC, id DESC LIMIT 1`,
      params
    );
    return (rows[0] as { id: number } | undefined)?.id ?? null;
  },

  async createQuizAttemptWithQuestions(data: {
    studentId: number;
    courseId: number;
    moduleId?: number | null;
    questionSetId: number | null;
    mode: QbQuizMode;
    questionIds: number[];
  }): Promise<QbQuizAttemptSummary> {
    await ensureQuestionBankSchema();

    return withTransaction(async (connection) => {
      const [attemptRes] = await connection.query<ResultSetHeader>(
        `INSERT INTO qb_quiz_attempts
         (student_id, course_id, module_id, question_set_id, quiz_mode, total_questions, status, started_at)
         VALUES (?, ?, ?, ?, ?, ?, 'in_progress', NOW())`,
        [
          data.studentId,
          data.courseId,
          data.moduleId ?? null,
          data.questionSetId,
          data.mode,
          data.questionIds.length,
        ]
      );
      const attemptId = attemptRes.insertId;

      for (let idx = 0; idx < data.questionIds.length; idx += 1) {
        await connection.query(
          `INSERT INTO qb_quiz_attempt_answers
           (attempt_id, question_id, question_order, selected_option, is_correct)
           VALUES (?, ?, ?, NULL, 0)`,
          [attemptId, data.questionIds[idx], idx + 1]
        );
      }

      const [rows] = await connection.query<RowDataPacket[]>(
        `SELECT qa.*, c.title as course_title, c.course_code, qs.title as set_title, cm.title as subject_title
         FROM qb_quiz_attempts qa
         JOIN courses c ON qa.course_id = c.id
         LEFT JOIN question_sets qs ON qa.question_set_id = qs.id
         LEFT JOIN course_modules cm ON qa.module_id = cm.id
         WHERE qa.id = ?`,
        [attemptId]
      );
      return rows[0] as QbQuizAttemptSummary;
    });
  },

  async getAttemptById(attemptId: number): Promise<QbQuizAttemptSummary | null> {
    await ensureQuestionBankSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT qa.*, c.title as course_title, c.course_code, qs.title as set_title, cm.title as subject_title
       FROM qb_quiz_attempts qa
       JOIN courses c ON qa.course_id = c.id
       LEFT JOIN question_sets qs ON qa.question_set_id = qs.id
       LEFT JOIN course_modules cm ON qa.module_id = cm.id
       WHERE qa.id = ?`,
      [attemptId]
    );
    return (rows[0] as QbQuizAttemptSummary | undefined) ?? null;
  },

  async getAttemptQuestions(attemptId: number): Promise<QbQuizQuestionItem[]> {
    await ensureQuestionBankSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT q.id, q.question_set_id, q.course_id, qaa.question_order,
              q.question_text, q.option_a, q.option_b, q.option_c, q.option_d,
              q.topic, u.full_name as uploader_name
       FROM qb_quiz_attempt_answers qaa
       JOIN question_bank_questions q ON qaa.question_id = q.id
       JOIN users u ON q.created_by = u.id
       WHERE qaa.attempt_id = ?
       ORDER BY qaa.question_order ASC`,
      [attemptId]
    );
    return rows as QbQuizQuestionItem[];
  },

  async getPracticeSingleQuestionFeedback(
    attemptId: number,
    questionId: number
  ): Promise<{
    correct_option: QuestionOption;
    explanation: string;
  } | null> {
    await ensureQuestionBankSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT q.correct_option, q.explanation
       FROM qb_quiz_attempt_answers qaa
       JOIN question_bank_questions q ON qaa.question_id = q.id
       WHERE qaa.attempt_id = ? AND qaa.question_id = ?`,
      [attemptId, questionId]
    );
    return (
      (rows[0] as
        | { correct_option: QuestionOption; explanation: string }
        | undefined) ?? null
    );
  },

  async submitQuizAttempt(data: {
    attemptId: number;
    answers: Array<{
      questionId: number;
      selectedOption?: QuestionOption | null;
    }>;
    timeTaken?: number;
  }): Promise<{
    attempt: QbQuizAttemptSummary;
    reviews: QbQuizAnswerReviewItem[];
  }> {
    await ensureQuestionBankSchema();

    return withTransaction(async (connection) => {
      const [attemptRows] = await connection.query<RowDataPacket[]>(
        'SELECT * FROM qb_quiz_attempts WHERE id = ? FOR UPDATE',
        [data.attemptId]
      );
      const attempt = attemptRows[0] as QbQuizAttemptSummary | undefined;
      if (!attempt) {
        throw new Error('Attempt not found');
      }

      const [expectedRows] = await connection.query<RowDataPacket[]>(
        `SELECT qaa.id, qaa.question_id, qaa.question_order, q.correct_option
         FROM qb_quiz_attempt_answers qaa
         JOIN question_bank_questions q ON qaa.question_id = q.id
         WHERE qaa.attempt_id = ?
         ORDER BY qaa.question_order ASC`,
        [data.attemptId]
      );

      const submittedMap = new Map<number, QuestionOption | null>();
      for (const a of data.answers) {
        submittedMap.set(a.questionId, a.selectedOption ?? null);
      }

      let correctCount = 0;
      let incorrectCount = 0;
      let unansweredCount = 0;

      for (const row of expectedRows as Array<{
        id: number;
        question_id: number;
        correct_option: QuestionOption;
      }>) {
        const chosen = submittedMap.get(row.question_id) ?? null;
        let isCorrect = false;
        if (!chosen) {
          unansweredCount += 1;
        } else if (chosen === row.correct_option) {
          isCorrect = true;
          correctCount += 1;
        } else {
          incorrectCount += 1;
        }

        await connection.query(
          `UPDATE qb_quiz_attempt_answers
           SET selected_option = ?, is_correct = ?
           WHERE id = ?`,
          [chosen, isCorrect ? 1 : 0, row.id]
        );
      }

      const totalQuestions = expectedRows.length;
      const percentage =
        totalQuestions > 0
          ? Number(((correctCount / totalQuestions) * 100).toFixed(2))
          : 0;

      const elapsedSeconds = Math.max(
        0,
        Math.round(
          (Date.now() - new Date(attempt.started_at).getTime()) / 1000
        )
      );
      const timeTaken =
        typeof data.timeTaken === 'number' && data.timeTaken >= 0
          ? Math.min(data.timeTaken, Math.max(elapsedSeconds + 60, 86400))
          : elapsedSeconds;

      await connection.query(
        `UPDATE qb_quiz_attempts
         SET correct_answers = ?,
             incorrect_answers = ?,
             unanswered_questions = ?,
             score = ?,
             percentage = ?,
             time_taken = ?,
             status = 'completed',
             submitted_at = NOW()
         WHERE id = ?`,
        [
          correctCount,
          incorrectCount,
          unansweredCount,
          correctCount,
          percentage,
          timeTaken,
          data.attemptId,
        ]
      );

      const [updatedRows] = await connection.query<RowDataPacket[]>(
        `SELECT qa.*, c.title as course_title, c.course_code, qs.title as set_title
         FROM qb_quiz_attempts qa
         JOIN courses c ON qa.course_id = c.id
         LEFT JOIN question_sets qs ON qa.question_set_id = qs.id
         WHERE qa.id = ?`,
        [data.attemptId]
      );

      const [reviewRows] = await connection.query<RowDataPacket[]>(
        `SELECT qaa.id, qaa.question_id, qaa.question_order,
                q.question_text, q.option_a, q.option_b, q.option_c, q.option_d,
                qaa.selected_option, q.correct_option, qaa.is_correct,
                q.explanation, q.topic
         FROM qb_quiz_attempt_answers qaa
         JOIN question_bank_questions q ON qaa.question_id = q.id
         WHERE qaa.attempt_id = ?
         ORDER BY qaa.question_order ASC`,
        [data.attemptId]
      );

      return {
        attempt: updatedRows[0] as QbQuizAttemptSummary,
        reviews: reviewRows as QbQuizAnswerReviewItem[],
      };
    });
  },

  async getAttemptReview(attemptId: number): Promise<QbQuizAnswerReviewItem[]> {
    await ensureQuestionBankSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT qaa.id, qaa.question_id, qaa.question_order,
              q.question_text, q.option_a, q.option_b, q.option_c, q.option_d,
              qaa.selected_option, q.correct_option, qaa.is_correct,
              q.explanation, q.topic
       FROM qb_quiz_attempt_answers qaa
       JOIN question_bank_questions q ON qaa.question_id = q.id
       WHERE qaa.attempt_id = ?
       ORDER BY qaa.question_order ASC`,
      [attemptId]
    );
    return rows as QbQuizAnswerReviewItem[];
  },

  async getStudentAttempts(
    studentId: number,
    courseId?: number
  ): Promise<QbQuizAttemptSummary[]> {
    await ensureQuestionBankSchema();
    let query = `
      SELECT qa.*, c.title as course_title, c.course_code, qs.title as set_title
      FROM qb_quiz_attempts qa
      JOIN courses c ON qa.course_id = c.id
      LEFT JOIN question_sets qs ON qa.question_set_id = qs.id
      WHERE qa.student_id = ? AND qa.status = 'completed'
    `;
    const params: unknown[] = [studentId];
    if (courseId) {
      query += ' AND qa.course_id = ?';
      params.push(courseId);
    }
    query += ' ORDER BY qa.submitted_at DESC, qa.id DESC LIMIT 50';
    const [rows] = await pool.query<RowDataPacket[]>(query, params);
    return rows as QbQuizAttemptSummary[];
  },
};
