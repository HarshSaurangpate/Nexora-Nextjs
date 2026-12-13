import { RowDataPacket } from 'mysql2/promise';
import { pool } from '@/lib/db/pool';

declare global {
  var __edusphereStudentMgmtSchemaReady: Promise<void> | undefined;
}

/**
 * Ensures non-destructive read-performance indexes exist for teacher Student Management queries.
 */
export async function ensureStudentManagementSchema(): Promise<void> {
  if (!globalThis.__edusphereStudentMgmtSchemaReady) {
    globalThis.__edusphereStudentMgmtSchemaReady = (async () => {
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT DISTINCT INDEX_NAME
         FROM INFORMATION_SCHEMA.STATISTICS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = 'users'
           AND INDEX_NAME = 'idx_users_role_name'`
      );
      if (rows.length === 0) {
        await pool.query(
          'ALTER TABLE users ADD INDEX idx_users_role_name (role, full_name)'
        );
      }
    })().catch((err) => {
      globalThis.__edusphereStudentMgmtSchemaReady = undefined;
      throw err;
    });
  }
  return globalThis.__edusphereStudentMgmtSchemaReady;
}
