import { queryOne, queryRows } from '@/lib/db/pool';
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

    const rows = await queryRows<{ question_hash: string }>(
      'SELECT question_hash FROM question_bank_questions WHERE course_id = $1 AND question_hash = ANY($2::text[])',
      [courseId, hashes]
    );
    return new Set(rows.map((r) => String(r.question_hash).trim()));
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

    return withTransaction(async (client) => {
      const moduleId = data.moduleId ?? null;
      const setRes = await client.query<{ id: number }>(
        `INSERT INTO question_sets (course_id, module_id, uploaded_by, title, original_file_name, question_count, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'approved')
         RETURNING id`,
        [
          data.courseId,
          moduleId,
          data.uploadedBy,
          data.title,
          data.originalFileName,
          data.questions.length,
        ]
      );
      const setId = Number(setRes.rows[0].id);

      if (data.questions.length > 0) {
        const setIds: number[] = [];
        const courseIds: number[] = [];
        const moduleIds: (number | null)[] = [];
        const texts: string[] = [];
        const hashes: string[] = [];
        const optAs: string[] = [];
        const optBs: string[] = [];
        const optCs: string[] = [];
        const optDs: string[] = [];
        const corrects: string[] = [];
        const explanations: string[] = [];
        const topics: (string | null)[] = [];
        const creators: number[] = [];

        for (const q of data.questions) {
          setIds.push(setId);
          courseIds.push(data.courseId);
          moduleIds.push(moduleId);
          texts.push(q.question_text);
          hashes.push(computeQuestionHash(q.question_text));
          optAs.push(q.option_a);
          optBs.push(q.option_b);
          optCs.push(q.option_c);
          optDs.push(q.option_d);
          corrects.push(q.correct_option);
          explanations.push(q.explanation);
          topics.push(q.topic || null);
          creators.push(data.uploadedBy);
        }

        await client.query(
          `INSERT INTO question_bank_questions
           (question_set_id, course_id, module_id, question_text, question_hash, option_a, option_b, option_c, option_d, correct_option, explanation, topic, created_by, status)
           SELECT *, 'approved'
           FROM UNNEST(
             $1::int[], $2::int[], $3::int[], $4::text[], $5::text[],
             $6::text[], $7::text[], $8::text[], $9::text[], $10::text[],
             $11::text[], $12::text[], $13::int[]
           )`,
          [
            setIds,
            courseIds,
            moduleIds,
            texts,
            hashes,
            optAs,
            optBs,
            optCs,
            optDs,
            corrects,
            explanations,
            topics,
            creators,
          ]
        );
      }

      const setRows = await queryRows<QuestionSetItem>(
        `SELECT qs.*, u.full_name AS uploader_name, cm.title AS subject_title
         FROM question_sets qs
         JOIN users u ON qs.uploaded_by = u.id
         LEFT JOIN course_modules cm ON qs.module_id = cm.id
         WHERE qs.id = $1`,
        [setId],
        client
      );

      // Explicitly omit correct_option & explanation from public/API browse representation
      const qRows = await queryRows<QuestionBankItem>(
        `SELECT q.id, q.question_set_id, q.course_id, q.module_id, cm.title AS subject_title,
                c.title AS course_title, c.course_code,
                q.question_text, q.option_a, q.option_b, q.option_c, q.option_d,
                q.topic, q.created_by, u.full_name AS uploader_name, q.status, q.created_at,
                0::int AS attempt_count
         FROM question_bank_questions q
         JOIN courses c ON q.course_id = c.id
         JOIN users u ON q.created_by = u.id
         LEFT JOIN course_modules cm ON q.module_id = cm.id
         WHERE q.question_set_id = $1
         ORDER BY q.id ASC`,
        [setId],
        client
      );

      return {
        questionSet: setRows[0],
        questions: qRows,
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

    let where = `WHERE q.course_id = $1 AND q.status = 'approved'`;
    const params: unknown[] = [courseId];

    if (filters.moduleId) {
      params.push(filters.moduleId);
      where += ` AND q.module_id = $${params.length}`;
    }

    if (filters.filter === 'my') {
      params.push(studentId);
      where += ` AND q.created_by = $${params.length}`;
    } else if (filters.filter === 'others') {
      params.push(studentId);
      where += ` AND q.created_by <> $${params.length}`;
    }

    if (filters.topic && filters.topic.trim()) {
      params.push(filters.topic.trim());
      where += ` AND q.topic = $${params.length}`;
    }

    if (filters.search && filters.search.trim()) {
      params.push(`%${filters.search.trim()}%`);
      const p = `$${params.length}`;
      where += ` AND (q.question_text ILIKE ${p} OR q.option_a ILIKE ${p} OR q.option_b ILIKE ${p} OR q.option_c ILIKE ${p} OR q.option_d ILIKE ${p} OR q.topic ILIKE ${p} OR cm.title ILIKE ${p})`;
    }

    const limitParamIdx = params.length + 1;
    const offsetParamIdx = params.length + 2;
    const moduleFilterSql = filters.moduleId ? ' AND module_id = $3' : '';
    const statsParams: unknown[] = filters.moduleId
      ? [studentId, courseId, filters.moduleId]
      : [studentId, courseId];
    const setFilterSql = filters.moduleId ? ' AND qs.module_id = $2' : '';
    const setParams: unknown[] = filters.moduleId
      ? [courseId, filters.moduleId]
      : [courseId];
    const topicModuleSql = filters.moduleId ? ' AND module_id = $2' : '';

    const [countRow, rows, statRow, setsList, topicRows, subjectRows] =
      await Promise.all([
        queryOne<{ total: number }>(
          `SELECT COUNT(*)::int AS total
           FROM question_bank_questions q
           LEFT JOIN course_modules cm ON q.module_id = cm.id
           ${where}`,
          params
        ),
        queryRows<QuestionBankItem>(
          `SELECT q.id, q.question_set_id, q.course_id, q.module_id, cm.title AS subject_title,
                  c.title AS course_title, c.course_code,
                  q.question_text, q.option_a, q.option_b, q.option_c, q.option_d,
                  q.topic, q.created_by, u.full_name AS uploader_name, q.status, q.created_at,
                  COALESCE(ans_cnt.cnt, 0)::int AS attempt_count
           FROM question_bank_questions q
           JOIN courses c ON q.course_id = c.id
           JOIN users u ON q.created_by = u.id
           LEFT JOIN course_modules cm ON q.module_id = cm.id
           LEFT JOIN (
             SELECT question_id, COUNT(*)::int AS cnt
             FROM qb_quiz_attempt_answers
             GROUP BY question_id
           ) ans_cnt ON ans_cnt.question_id = q.id
           ${where}
           ORDER BY q.created_at DESC, q.id DESC
           LIMIT $${limitParamIdx} OFFSET $${offsetParamIdx}`,
          [...params, limit, offset]
        ),
        queryOne<{
          total_questions?: number;
          total_contributors?: number;
          my_questions?: number;
        }>(
          `SELECT
            COUNT(*)::int AS total_questions,
            COUNT(DISTINCT created_by)::int AS total_contributors,
            COALESCE(SUM(CASE WHEN created_by = $1 THEN 1 ELSE 0 END), 0)::int AS my_questions
           FROM question_bank_questions
           WHERE course_id = $2 AND status = 'approved'${moduleFilterSql}`,
          statsParams
        ),
        queryRows<QuestionSetItem>(
          `SELECT qs.*, u.full_name AS uploader_name, cm.title AS subject_title,
            COALESCE(att_cnt.cnt, 0)::int AS attempt_count
           FROM question_sets qs
           JOIN users u ON qs.uploaded_by = u.id
           LEFT JOIN course_modules cm ON qs.module_id = cm.id
           LEFT JOIN (
             SELECT question_set_id, COUNT(*)::int AS cnt
             FROM qb_quiz_attempts
             WHERE status = 'completed' AND question_set_id IS NOT NULL
             GROUP BY question_set_id
           ) att_cnt ON att_cnt.question_set_id = qs.id
           WHERE qs.course_id = $1 AND qs.status = 'approved'${setFilterSql}
           ORDER BY qs.created_at DESC`,
          setParams
        ),
        queryRows<{ topic: string }>(
          `SELECT DISTINCT topic
           FROM question_bank_questions
           WHERE course_id = $1 AND status = 'approved'${topicModuleSql} AND topic IS NOT NULL AND topic <> ''
           ORDER BY topic ASC`,
          setParams
        ),
        queryRows<QuestionBankSubjectItem>(
          `SELECT cm.id, cm.course_id, cm.module_number, cm.title, cm.duration_hours,
            COALESCE(q_cnt.cnt, 0)::int AS question_count
           FROM course_modules cm
           LEFT JOIN (
             SELECT module_id, COUNT(*)::int AS cnt
             FROM question_bank_questions
             WHERE course_id = $1 AND status = 'approved' AND module_id IS NOT NULL
             GROUP BY module_id
           ) q_cnt ON q_cnt.module_id = cm.id
           WHERE cm.course_id = $1
           ORDER BY cm.module_number ASC, cm.id ASC`,
          [courseId]
        ),
      ]);

    const total = Number(countRow?.total ?? 0);

    const totalQuestions = Number(statRow?.total_questions ?? 0);

    return {
      questions: rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      stats: {
        total_questions: totalQuestions,
        total_contributors: Number(statRow?.total_contributors ?? 0),
        total_quizzes_available:
          setsList.length + (totalQuestions > 0 ? 2 : 0),
        my_questions: Number(statRow?.my_questions ?? 0),
      },
      topics: topicRows.map((t) => String(t.topic)),
      questionSets: setsList,
      subjects: subjectRows,
    };
  },

  async getQuestionById(
    courseId: number,
    questionId: number
  ): Promise<QuestionBankItem | null> {
    await ensureQuestionBankSchema();
    return queryOne<QuestionBankItem>(
      `SELECT q.id, q.question_set_id, q.course_id, c.title AS course_title, c.course_code,
              q.question_text, q.option_a, q.option_b, q.option_c, q.option_d,
              q.topic, q.created_by, u.full_name AS uploader_name, q.status, q.created_at,
              (SELECT COUNT(*)::int FROM qb_quiz_attempt_answers qaa WHERE qaa.question_id = q.id) AS attempt_count
       FROM question_bank_questions q
       JOIN courses c ON q.course_id = c.id
       JOIN users u ON q.created_by = u.id
       WHERE q.course_id = $1 AND q.id = $2 AND q.status = 'approved'`,
      [courseId, questionId]
    );
  },

  async deleteQuestionOwnedByStudent(
    courseId: number,
    questionId: number,
    studentId: number
  ): Promise<{ deleted: boolean; found: boolean; owned: boolean }> {
    await ensureQuestionBankSchema();
    const existing = await queryOne<{
      id: number;
      created_by: number;
      question_set_id: number;
    }>(
      'SELECT id, created_by, question_set_id FROM question_bank_questions WHERE id = $1 AND course_id = $2',
      [questionId, courseId]
    );

    if (!existing) {
      return { deleted: false, found: false, owned: false };
    }
    if (existing.created_by !== studentId) {
      return { deleted: false, found: true, owned: false };
    }

    await withTransaction(async (client) => {
      await client.query('DELETE FROM question_bank_questions WHERE id = $1', [
        questionId,
      ]);
      const remRow = await queryOne<{ cnt: number }>(
        'SELECT COUNT(*)::int AS cnt FROM question_bank_questions WHERE question_set_id = $1',
        [existing.question_set_id],
        client
      );
      const remaining = Number(remRow?.cnt ?? 0);
      if (remaining === 0) {
        await client.query('DELETE FROM question_sets WHERE id = $1', [
          existing.question_set_id,
        ]);
      } else {
        await client.query(
          'UPDATE question_sets SET question_count = $1 WHERE id = $2',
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

    let where = `WHERE q.course_id = $1 AND q.status = 'approved'`;
    const params: unknown[] = [options.courseId];

    if (options.moduleId) {
      params.push(options.moduleId);
      where += ` AND q.module_id = $${params.length}`;
    }

    if (options.mode === 'quick' && options.questionSetId) {
      params.push(options.questionSetId);
      where += ` AND q.question_set_id = $${params.length}`;
    }

    if (options.topic && options.topic.trim()) {
      params.push(options.topic.trim());
      where += ` AND q.topic = $${params.length}`;
    }

    const orderBy =
      options.mode === 'random'
        ? 'ORDER BY RANDOM()'
        : options.mode === 'quick'
          ? 'ORDER BY q.id ASC'
          : 'ORDER BY q.created_at DESC, q.id ASC';

    let limitClause = '';
    if (!(options.mode === 'quick' && options.questionSetId)) {
      params.push(options.limit);
      limitClause = `LIMIT $${params.length}`;
    }

    const rows = await queryRows<Omit<QbQuizQuestionItem, 'question_order'>>(
      `SELECT q.id, q.question_set_id, q.course_id, q.module_id, cm.title AS subject_title,
              q.question_text, q.option_a, q.option_b, q.option_c, q.option_d,
              q.topic, u.full_name AS uploader_name
       FROM question_bank_questions q
       JOIN users u ON q.created_by = u.id
       LEFT JOIN course_modules cm ON q.module_id = cm.id
       ${where}
       ${orderBy}
       ${limitClause}`,
      params
    );

    return rows.map((r, idx) => ({
      ...r,
      question_order: idx + 1,
    }));
  },

  async getLatestQuestionSetId(
    courseId: number,
    moduleId?: number | null
  ): Promise<number | null> {
    await ensureQuestionBankSchema();
    const modClause = moduleId ? ' AND module_id = $2' : '';
    const params = moduleId ? [courseId, moduleId] : [courseId];
    const row = await queryOne<{ id: number }>(
      `SELECT id FROM question_sets WHERE course_id = $1 AND status = 'approved'${modClause} ORDER BY created_at DESC, id DESC LIMIT 1`,
      params
    );
    return row?.id ?? null;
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

    return withTransaction(async (client) => {
      const attemptRes = await client.query<{ id: number }>(
        `INSERT INTO qb_quiz_attempts
         (student_id, course_id, module_id, question_set_id, quiz_mode, total_questions, status, started_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'in_progress', NOW())
         RETURNING id`,
        [
          data.studentId,
          data.courseId,
          data.moduleId ?? null,
          data.questionSetId,
          data.mode,
          data.questionIds.length,
        ]
      );
      const attemptId = Number(attemptRes.rows[0].id);

      if (data.questionIds.length > 0) {
        const orders = data.questionIds.map((_, idx) => idx + 1);
        await client.query(
          `INSERT INTO qb_quiz_attempt_answers
           (attempt_id, question_id, question_order, selected_option, is_correct)
           SELECT $1, t.question_id, t.question_order, NULL, FALSE
           FROM UNNEST($2::int[], $3::int[]) AS t(question_id, question_order)`,
          [attemptId, data.questionIds, orders]
        );
      }

      const row = await queryOne<QbQuizAttemptSummary>(
        `SELECT qa.*, c.title AS course_title, c.course_code, qs.title AS set_title, cm.title AS subject_title
         FROM qb_quiz_attempts qa
         JOIN courses c ON qa.course_id = c.id
         LEFT JOIN question_sets qs ON qa.question_set_id = qs.id
         LEFT JOIN course_modules cm ON qa.module_id = cm.id
         WHERE qa.id = $1`,
        [attemptId],
        client
      );
      return row!;
    });
  },

  async getAttemptById(attemptId: number): Promise<QbQuizAttemptSummary | null> {
    await ensureQuestionBankSchema();
    return queryOne<QbQuizAttemptSummary>(
      `SELECT qa.*, c.title AS course_title, c.course_code, qs.title AS set_title, cm.title AS subject_title
       FROM qb_quiz_attempts qa
       JOIN courses c ON qa.course_id = c.id
       LEFT JOIN question_sets qs ON qa.question_set_id = qs.id
       LEFT JOIN course_modules cm ON qa.module_id = cm.id
       WHERE qa.id = $1`,
      [attemptId]
    );
  },

  async getAttemptQuestions(attemptId: number): Promise<QbQuizQuestionItem[]> {
    await ensureQuestionBankSchema();
    return queryRows<QbQuizQuestionItem>(
      `SELECT q.id, q.question_set_id, q.course_id, qaa.question_order,
              q.question_text, q.option_a, q.option_b, q.option_c, q.option_d,
              q.topic, u.full_name AS uploader_name
       FROM qb_quiz_attempt_answers qaa
       JOIN question_bank_questions q ON qaa.question_id = q.id
       JOIN users u ON q.created_by = u.id
       WHERE qaa.attempt_id = $1
       ORDER BY qaa.question_order ASC`,
      [attemptId]
    );
  },

  async getPracticeSingleQuestionFeedback(
    attemptId: number,
    questionId: number
  ): Promise<{
    correct_option: QuestionOption;
    explanation: string;
  } | null> {
    await ensureQuestionBankSchema();
    return queryOne<{ correct_option: QuestionOption; explanation: string }>(
      `SELECT q.correct_option, q.explanation
       FROM qb_quiz_attempt_answers qaa
       JOIN question_bank_questions q ON qaa.question_id = q.id
       WHERE qaa.attempt_id = $1 AND qaa.question_id = $2`,
      [attemptId, questionId]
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

    return withTransaction(async (client) => {
      const attempt = await queryOne<QbQuizAttemptSummary>(
        'SELECT * FROM qb_quiz_attempts WHERE id = $1 FOR UPDATE',
        [data.attemptId],
        client
      );
      if (!attempt) {
        throw new Error('Attempt not found');
      }

      const expectedRows = await queryRows<{
        id: number;
        question_id: number;
        correct_option: QuestionOption;
      }>(
        `SELECT qaa.id, qaa.question_id, qaa.question_order, q.correct_option
         FROM qb_quiz_attempt_answers qaa
         JOIN question_bank_questions q ON qaa.question_id = q.id
         WHERE qaa.attempt_id = $1
         ORDER BY qaa.question_order ASC`,
        [data.attemptId],
        client
      );

      const submittedMap = new Map<number, QuestionOption | null>();
      for (const a of data.answers) {
        submittedMap.set(a.questionId, a.selectedOption ?? null);
      }

      let correctCount = 0;
      let incorrectCount = 0;
      let unansweredCount = 0;

      for (const row of expectedRows) {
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

        await client.query(
          `UPDATE qb_quiz_attempt_answers
           SET selected_option = $1, is_correct = $2
           WHERE id = $3`,
          [chosen, isCorrect, row.id]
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

      await client.query(
        `UPDATE qb_quiz_attempts
         SET correct_answers = $1,
             incorrect_answers = $2,
             unanswered_questions = $3,
             score = $4,
             percentage = $5,
             time_taken = $6,
             status = 'completed',
             submitted_at = NOW()
         WHERE id = $7`,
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

      const updatedAttempt = await queryOne<QbQuizAttemptSummary>(
        `SELECT qa.*, c.title AS course_title, c.course_code, qs.title AS set_title
         FROM qb_quiz_attempts qa
         JOIN courses c ON qa.course_id = c.id
         LEFT JOIN question_sets qs ON qa.question_set_id = qs.id
         WHERE qa.id = $1`,
        [data.attemptId],
        client
      );

      const reviewRows = await queryRows<QbQuizAnswerReviewItem>(
        `SELECT qaa.id, qaa.question_id, qaa.question_order,
                q.question_text, q.option_a, q.option_b, q.option_c, q.option_d,
                qaa.selected_option, q.correct_option, qaa.is_correct,
                q.explanation, q.topic
         FROM qb_quiz_attempt_answers qaa
         JOIN question_bank_questions q ON qaa.question_id = q.id
         WHERE qaa.attempt_id = $1
         ORDER BY qaa.question_order ASC`,
        [data.attemptId],
        client
      );

      return {
        attempt: updatedAttempt!,
        reviews: reviewRows,
      };
    });
  },

  async getAttemptReview(attemptId: number): Promise<QbQuizAnswerReviewItem[]> {
    await ensureQuestionBankSchema();
    return queryRows<QbQuizAnswerReviewItem>(
      `SELECT qaa.id, qaa.question_id, qaa.question_order,
              q.question_text, q.option_a, q.option_b, q.option_c, q.option_d,
              qaa.selected_option, q.correct_option, qaa.is_correct,
              q.explanation, q.topic
       FROM qb_quiz_attempt_answers qaa
       JOIN question_bank_questions q ON qaa.question_id = q.id
       WHERE qaa.attempt_id = $1
       ORDER BY qaa.question_order ASC`,
      [attemptId]
    );
  },

  async getStudentAttempts(
    studentId: number,
    courseId?: number
  ): Promise<QbQuizAttemptSummary[]> {
    await ensureQuestionBankSchema();
    let query = `
      SELECT qa.*, c.title AS course_title, c.course_code, qs.title AS set_title
      FROM qb_quiz_attempts qa
      JOIN courses c ON qa.course_id = c.id
      LEFT JOIN question_sets qs ON qa.question_set_id = qs.id
      WHERE qa.student_id = $1 AND qa.status = 'completed'
    `;
    const params: unknown[] = [studentId];
    if (courseId) {
      params.push(courseId);
      query += ` AND qa.course_id = $${params.length}`;
    }
    query += ' ORDER BY qa.submitted_at DESC, qa.id DESC LIMIT 50';
    return queryRows<QbQuizAttemptSummary>(query, params);
  },
};
