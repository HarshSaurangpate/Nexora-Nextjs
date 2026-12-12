import { RowDataPacket } from 'mysql2/promise';
import { pool } from '@/lib/db/pool';

declare global {
  var __edusphereQbSchemaReady: Promise<void> | undefined;
}

const CREATE_TABLES_SQL: string[] = [
  `CREATE TABLE IF NOT EXISTS question_sets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    module_id INT DEFAULT NULL,
    uploaded_by INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    original_file_name VARCHAR(255) NOT NULL,
    question_count INT NOT NULL DEFAULT 4,
    status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'approved',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_qsets_course (course_id),
    INDEX idx_qsets_module (module_id),
    INDEX idx_qsets_uploader (uploaded_by),
    INDEX idx_qsets_status (status),
    CONSTRAINT fk_qsets_course FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE CASCADE,
    CONSTRAINT fk_qsets_module FOREIGN KEY (module_id) REFERENCES course_modules (id) ON DELETE SET NULL,
    CONSTRAINT fk_qsets_uploader FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS question_bank_questions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    question_set_id INT NOT NULL,
    course_id INT NOT NULL,
    module_id INT DEFAULT NULL,
    question_text TEXT NOT NULL,
    question_hash CHAR(64) NOT NULL,
    option_a VARCHAR(500) NOT NULL,
    option_b VARCHAR(500) NOT NULL,
    option_c VARCHAR(500) NOT NULL,
    option_d VARCHAR(500) NOT NULL,
    correct_option ENUM('A', 'B', 'C', 'D') NOT NULL,
    explanation TEXT NOT NULL,
    topic VARCHAR(100) DEFAULT NULL,
    created_by INT NOT NULL,
    status ENUM('approved', 'rejected') NOT NULL DEFAULT 'approved',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE INDEX idx_qb_course_hash (course_id, question_hash),
    INDEX idx_qb_set (question_set_id),
    INDEX idx_qb_course_status (course_id, status),
    INDEX idx_qb_module (module_id),
    INDEX idx_qb_topic (topic),
    INDEX idx_qb_creator (created_by),
    CONSTRAINT fk_qb_set FOREIGN KEY (question_set_id) REFERENCES question_sets (id) ON DELETE CASCADE,
    CONSTRAINT fk_qb_course FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE CASCADE,
    CONSTRAINT fk_qb_module FOREIGN KEY (module_id) REFERENCES course_modules (id) ON DELETE SET NULL,
    CONSTRAINT fk_qb_creator FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS qb_quiz_attempts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    course_id INT NOT NULL,
    module_id INT DEFAULT NULL,
    question_set_id INT DEFAULT NULL,
    quiz_mode ENUM('practice', 'quick', 'random') NOT NULL DEFAULT 'practice',
    total_questions INT NOT NULL,
    correct_answers INT NOT NULL DEFAULT 0,
    incorrect_answers INT NOT NULL DEFAULT 0,
    unanswered_questions INT NOT NULL DEFAULT 0,
    score INT NOT NULL DEFAULT 0,
    percentage DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    time_taken INT NOT NULL DEFAULT 0,
    status ENUM('in_progress', 'completed') NOT NULL DEFAULT 'in_progress',
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    submitted_at DATETIME DEFAULT NULL,
    INDEX idx_qb_attempts_student (student_id, course_id),
    INDEX idx_qb_attempts_module (module_id),
    INDEX idx_qb_attempts_set (question_set_id),
    INDEX idx_qb_attempts_status (status),
    CONSTRAINT fk_qb_attempts_student FOREIGN KEY (student_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_qb_attempts_course FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE CASCADE,
    CONSTRAINT fk_qb_attempts_module FOREIGN KEY (module_id) REFERENCES course_modules (id) ON DELETE SET NULL,
    CONSTRAINT fk_qb_attempts_set FOREIGN KEY (question_set_id) REFERENCES question_sets (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS qb_quiz_attempt_answers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    attempt_id INT NOT NULL,
    question_id INT NOT NULL,
    question_order INT NOT NULL DEFAULT 1,
    selected_option ENUM('A', 'B', 'C', 'D') DEFAULT NULL,
    is_correct BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE INDEX idx_qb_attempt_question_unique (attempt_id, question_id),
    INDEX idx_qb_attempt_answers_question (question_id),
    CONSTRAINT fk_qb_ans_attempt FOREIGN KEY (attempt_id) REFERENCES qb_quiz_attempts (id) ON DELETE CASCADE,
    CONSTRAINT fk_qb_ans_question FOREIGN KEY (question_id) REFERENCES question_bank_questions (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

async function ensureModuleColumn(
  tableName: string,
  indexName: string,
  fkName: string
): Promise<void> {
  const [cols] = await pool.query<RowDataPacket[]>(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = 'module_id'`,
    [tableName]
  );

  if (cols.length === 0) {
    await pool.query(
      `ALTER TABLE ${tableName}
       ADD COLUMN module_id INT DEFAULT NULL AFTER course_id,
       ADD INDEX ${indexName} (module_id),
       ADD CONSTRAINT ${fkName}
         FOREIGN KEY (module_id) REFERENCES course_modules (id)
         ON DELETE SET NULL`
    );
  }
}

/**
 * Ensures collaborative Question Bank tables and module_id columns exist
 * without altering or destroying existing data.
 */
export async function ensureQuestionBankSchema(): Promise<void> {
  if (!globalThis.__edusphereQbSchemaReady) {
    globalThis.__edusphereQbSchemaReady = (async () => {
      for (const sql of CREATE_TABLES_SQL) {
        await pool.query(sql);
      }
      await ensureModuleColumn('question_sets', 'idx_qsets_module', 'fk_qsets_module');
      await ensureModuleColumn(
        'question_bank_questions',
        'idx_qb_module',
        'fk_qb_module'
      );
      await ensureModuleColumn(
        'qb_quiz_attempts',
        'idx_qb_attempts_module',
        'fk_qb_attempts_module'
      );
    })().catch((err) => {
      globalThis.__edusphereQbSchemaReady = undefined;
      throw err;
    });
  }
  return globalThis.__edusphereQbSchemaReady;
}
