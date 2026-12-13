import { RowDataPacket } from 'mysql2/promise';
import { pool } from '@/lib/db/pool';

declare global {
  var __edusphereAuthRbacSchemaReady: Promise<void> | undefined;
}

/**
 * Ensures RBAC, Admin role, Teacher approval lifecycle columns, token_version,
 * and teacher_approval_logs exist idempotently without modifying existing accounts.
 */
export async function ensureAuthRbacSchema(): Promise<void> {
  if (!globalThis.__edusphereAuthRbacSchemaReady) {
    globalThis.__edusphereAuthRbacSchemaReady = (async () => {
      const [colRows] = await pool.query<RowDataPacket[]>(
        `SELECT COLUMN_NAME, COLUMN_TYPE
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users'`
      );
      const colMap = new Map<string, string>(
        colRows.map((r) => [String(r.COLUMN_NAME), String(r.COLUMN_TYPE ?? '')])
      );

      const alterClauses: string[] = [];
      const roleType = colMap.get('role') ?? '';
      if (!roleType.includes("'admin'")) {
        alterClauses.push(
          "MODIFY COLUMN role ENUM('teacher', 'student', 'admin') NOT NULL DEFAULT 'student'"
        );
      }
      if (!colMap.has('account_status')) {
        alterClauses.push(
          "ADD COLUMN account_status ENUM('PENDING', 'ACTIVE', 'REJECTED', 'SUSPENDED') NOT NULL DEFAULT 'ACTIVE' AFTER is_email_verified"
        );
      }
      if (!colMap.has('token_version')) {
        alterClauses.push(
          'ADD COLUMN token_version INT NOT NULL DEFAULT 1 AFTER account_status'
        );
      }
      if (!colMap.has('created_by')) {
        alterClauses.push(
          'ADD COLUMN created_by INT DEFAULT NULL AFTER token_version'
        );
      }
      if (!colMap.has('approved_by')) {
        alterClauses.push(
          'ADD COLUMN approved_by INT DEFAULT NULL AFTER created_by'
        );
      }
      if (!colMap.has('approved_at')) {
        alterClauses.push(
          'ADD COLUMN approved_at DATETIME DEFAULT NULL AFTER approved_by'
        );
      }
      if (!colMap.has('status_reason')) {
        alterClauses.push(
          'ADD COLUMN status_reason VARCHAR(500) DEFAULT NULL AFTER approved_at'
        );
      }

      if (alterClauses.length > 0) {
        await pool.query(`ALTER TABLE users ${alterClauses.join(', ')}`);
      }

      const [idxRows] = await pool.query<RowDataPacket[]>(
        `SELECT DISTINCT INDEX_NAME
         FROM INFORMATION_SCHEMA.STATISTICS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users'`
      );
      const idxNames = new Set(idxRows.map((r) => String(r.INDEX_NAME)));

      const [fkRows] = await pool.query<RowDataPacket[]>(
        `SELECT CONSTRAINT_NAME
         FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = 'users'
           AND CONSTRAINT_TYPE = 'FOREIGN KEY'`
      );
      const fkNames = new Set(fkRows.map((r) => String(r.CONSTRAINT_NAME)));

      const relClauses: string[] = [];
      if (!idxNames.has('idx_users_role_status')) {
        relClauses.push('ADD INDEX idx_users_role_status (role, account_status)');
      }
      if (!fkNames.has('fk_users_created_by')) {
        relClauses.push(
          'ADD CONSTRAINT fk_users_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL'
        );
      }
      if (!fkNames.has('fk_users_approved_by')) {
        relClauses.push(
          'ADD CONSTRAINT fk_users_approved_by FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL'
        );
      }

      if (relClauses.length > 0) {
        await pool.query(`ALTER TABLE users ${relClauses.join(', ')}`);
      }

      await pool.query(
        `CREATE TABLE IF NOT EXISTS teacher_approval_logs (
          id INT AUTO_INCREMENT PRIMARY KEY,
          teacher_id INT NOT NULL,
          action ENUM('CREATED', 'INVITED', 'APPROVED', 'REJECTED', 'ACTIVATED', 'SUSPENDED', 'COURSES_UPDATED') NOT NULL,
          actor_id INT DEFAULT NULL,
          reason VARCHAR(500) DEFAULT NULL,
          details TEXT DEFAULT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_teacher_logs_teacher (teacher_id, created_at),
          INDEX idx_teacher_logs_actor (actor_id),
          CONSTRAINT fk_teacher_logs_teacher FOREIGN KEY (teacher_id) REFERENCES users (id) ON DELETE CASCADE,
          CONSTRAINT fk_teacher_logs_actor FOREIGN KEY (actor_id) REFERENCES users (id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
      );
    })().catch((err) => {
      globalThis.__edusphereAuthRbacSchemaReady = undefined;
      throw err;
    });
  }
  return globalThis.__edusphereAuthRbacSchemaReady;
}
