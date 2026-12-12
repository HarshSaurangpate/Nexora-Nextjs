import { RowDataPacket } from 'mysql2/promise';
import { pool } from '@/lib/db/pool';

declare global {
  var __edusphereAssignmentSchemaReady: Promise<void> | undefined;
}

const CREATE_ASSIGNMENT_EXTENSION_TABLES_SQL: string[] = [
  `CREATE TABLE IF NOT EXISTS assignment_attachments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    assignment_id INT NOT NULL,
    file_url VARCHAR(500) NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    mime_type VARCHAR(150) DEFAULT NULL,
    file_size INT DEFAULT NULL,
    uploaded_by INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_assign_attach_assignment (assignment_id),
    CONSTRAINT fk_assign_attach_assignment FOREIGN KEY (assignment_id) REFERENCES assignments (id) ON DELETE CASCADE,
    CONSTRAINT fk_assign_attach_uploader FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS assignment_submission_versions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    submission_id INT NOT NULL,
    version_number INT NOT NULL,
    file_url VARCHAR(500) DEFAULT NULL,
    original_filename VARCHAR(255) DEFAULT NULL,
    mime_type VARCHAR(150) DEFAULT NULL,
    file_size INT DEFAULT NULL,
    submission_text TEXT DEFAULT NULL,
    is_late BOOLEAN NOT NULL DEFAULT FALSE,
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE INDEX idx_sub_ver_unique (submission_id, version_number),
    INDEX idx_sub_ver_submission (submission_id),
    CONSTRAINT fk_sub_ver_submission FOREIGN KEY (submission_id) REFERENCES assignment_submissions (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS assignment_evaluation_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    submission_id INT NOT NULL,
    version_number INT NOT NULL DEFAULT 1,
    evaluator_id INT DEFAULT NULL,
    marks INT DEFAULT NULL,
    max_marks INT NOT NULL DEFAULT 100,
    status ENUM('evaluated', 'incomplete', 'needs_resubmission') NOT NULL,
    feedback TEXT DEFAULT NULL,
    incomplete_reason TEXT DEFAULT NULL,
    evaluated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_eval_hist_submission (submission_id, evaluated_at),
    INDEX idx_eval_hist_evaluator (evaluator_id),
    CONSTRAINT fk_eval_hist_submission FOREIGN KEY (submission_id) REFERENCES assignment_submissions (id) ON DELETE CASCADE,
    CONSTRAINT fk_eval_hist_evaluator FOREIGN KEY (evaluator_id) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

async function getColumnMap(
  tableName: string
): Promise<Map<string, string>> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT COLUMN_NAME, COLUMN_TYPE
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [tableName]
  );
  const map = new Map<string, string>();
  for (const row of rows) {
    map.set(String(row.COLUMN_NAME), String(row.COLUMN_TYPE ?? ''));
  }
  return map;
}

async function getIndexNames(tableName: string): Promise<Set<string>> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT DISTINCT INDEX_NAME
     FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [tableName]
  );
  return new Set(rows.map((r) => String(r.INDEX_NAME)));
}

async function getForeignKeyNames(tableName: string): Promise<Set<string>> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT CONSTRAINT_NAME
     FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND CONSTRAINT_TYPE = 'FOREIGN KEY'`,
    [tableName]
  );
  return new Set(rows.map((r) => String(r.CONSTRAINT_NAME)));
}

/**
 * Ensures subject-wise assignment, attachment, submission version history, and evaluation audit
 * schema extensions exist idempotently without modifying existing academic data.
 */
export async function ensureAssignmentSchema(): Promise<void> {
  if (!globalThis.__edusphereAssignmentSchemaReady) {
    globalThis.__edusphereAssignmentSchemaReady = (async () => {
      // 1. Additive upgrades on assignments table
      const assignCols = await getColumnMap('assignments');
      const assignAlterClauses: string[] = [];

      if (!assignCols.has('module_id')) {
        assignAlterClauses.push(
          'ADD COLUMN module_id INT DEFAULT NULL AFTER course_id'
        );
      }
      if (!assignCols.has('created_by')) {
        assignAlterClauses.push(
          'ADD COLUMN created_by INT DEFAULT NULL AFTER attachment_url'
        );
      }
      if (!assignCols.has('allowed_file_types')) {
        assignAlterClauses.push(
          'ADD COLUMN allowed_file_types JSON DEFAULT NULL AFTER max_marks'
        );
      }
      if (!assignCols.has('max_file_size_mb')) {
        assignAlterClauses.push(
          'ADD COLUMN max_file_size_mb INT NOT NULL DEFAULT 10 AFTER allowed_file_types'
        );
      }
      if (!assignCols.has('allow_resubmission')) {
        assignAlterClauses.push(
          'ADD COLUMN allow_resubmission BOOLEAN NOT NULL DEFAULT TRUE AFTER allow_late_submission'
        );
      }
      if (!assignCols.has('status')) {
        assignAlterClauses.push(
          "ADD COLUMN status ENUM('draft', 'published', 'closed', 'archived') NOT NULL DEFAULT 'published' AFTER allow_resubmission"
        );
      }
      if (!assignCols.has('published_at')) {
        assignAlterClauses.push(
          'ADD COLUMN published_at DATETIME DEFAULT NULL AFTER status'
        );
      }

      if (assignAlterClauses.length > 0) {
        await pool.query(
          `ALTER TABLE assignments ${assignAlterClauses.join(', ')}`
        );
      }

      const assignIndexes = await getIndexNames('assignments');
      const assignFks = await getForeignKeyNames('assignments');
      const assignRelClauses: string[] = [];

      if (!assignIndexes.has('idx_assignments_module')) {
        assignRelClauses.push('ADD INDEX idx_assignments_module (module_id)');
      }
      if (!assignIndexes.has('idx_assignments_status')) {
        assignRelClauses.push('ADD INDEX idx_assignments_status (status)');
      }
      if (!assignIndexes.has('idx_assignments_created_by')) {
        assignRelClauses.push(
          'ADD INDEX idx_assignments_created_by (created_by)'
        );
      }
      if (!assignFks.has('fk_assignments_module')) {
        assignRelClauses.push(
          'ADD CONSTRAINT fk_assignments_module FOREIGN KEY (module_id) REFERENCES course_modules (id) ON DELETE SET NULL'
        );
      }
      if (!assignFks.has('fk_assignments_created_by')) {
        assignRelClauses.push(
          'ADD CONSTRAINT fk_assignments_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL'
        );
      }

      if (assignRelClauses.length > 0) {
        await pool.query(
          `ALTER TABLE assignments ${assignRelClauses.join(', ')}`
        );
      }

      await pool.query(
        `UPDATE assignments
         SET published_at = COALESCE(published_at, created_at)
         WHERE status = 'published' AND published_at IS NULL`
      );

      // 2. Additive upgrades on assignment_submissions table
      const subCols = await getColumnMap('assignment_submissions');
      const subAlterClauses: string[] = [];

      if (!subCols.has('original_filename')) {
        subAlterClauses.push(
          'ADD COLUMN original_filename VARCHAR(255) DEFAULT NULL AFTER file_url'
        );
      }
      if (!subCols.has('mime_type')) {
        subAlterClauses.push(
          'ADD COLUMN mime_type VARCHAR(150) DEFAULT NULL AFTER original_filename'
        );
      }
      if (!subCols.has('file_size')) {
        subAlterClauses.push(
          'ADD COLUMN file_size INT DEFAULT NULL AFTER mime_type'
        );
      }
      if (!subCols.has('incomplete_reason')) {
        subAlterClauses.push(
          'ADD COLUMN incomplete_reason TEXT DEFAULT NULL AFTER feedback'
        );
      }
      if (!subCols.has('evaluated_by')) {
        subAlterClauses.push(
          'ADD COLUMN evaluated_by INT DEFAULT NULL AFTER evaluated_at'
        );
      }

      const subStatusType = subCols.get('status') ?? '';
      if (!subStatusType.includes('needs_resubmission')) {
        subAlterClauses.push(
          "MODIFY COLUMN status ENUM('submitted', 'under_evaluation', 'evaluated', 'incomplete', 'needs_resubmission') NOT NULL DEFAULT 'submitted'"
        );
      }

      if (!subCols.has('current_version')) {
        subAlterClauses.push(
          'ADD COLUMN current_version INT NOT NULL DEFAULT 1 AFTER status'
        );
      }
      if (!subCols.has('is_late')) {
        subAlterClauses.push(
          'ADD COLUMN is_late BOOLEAN NOT NULL DEFAULT FALSE AFTER current_version'
        );
      }
      if (!subCols.has('allow_resubmit')) {
        subAlterClauses.push(
          'ADD COLUMN allow_resubmit BOOLEAN NOT NULL DEFAULT FALSE AFTER is_late'
        );
      }

      if (subAlterClauses.length > 0) {
        await pool.query(
          `ALTER TABLE assignment_submissions ${subAlterClauses.join(', ')}`
        );
      }

      const subIndexes = await getIndexNames('assignment_submissions');
      const subFks = await getForeignKeyNames('assignment_submissions');
      const subRelClauses: string[] = [];

      if (!subIndexes.has('idx_submissions_evaluated_by')) {
        subRelClauses.push(
          'ADD INDEX idx_submissions_evaluated_by (evaluated_by)'
        );
      }
      if (!subFks.has('fk_submissions_evaluator')) {
        subRelClauses.push(
          'ADD CONSTRAINT fk_submissions_evaluator FOREIGN KEY (evaluated_by) REFERENCES users (id) ON DELETE SET NULL'
        );
      }

      if (subRelClauses.length > 0) {
        await pool.query(
          `ALTER TABLE assignment_submissions ${subRelClauses.join(', ')}`
        );
      }

      // 3. Create supporting tables
      for (const sql of CREATE_ASSIGNMENT_EXTENSION_TABLES_SQL) {
        await pool.query(sql);
      }
    })().catch((err) => {
      globalThis.__edusphereAssignmentSchemaReady = undefined;
      throw err;
    });
  }
  return globalThis.__edusphereAssignmentSchemaReady;
}
