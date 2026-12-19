import { pool } from '@/lib/db/pool';

declare global {
  var __edusphereStudentMgmtSchemaReady: Promise<void> | undefined;
}

/**
 * Ensures non-destructive read-performance indexes exist for teacher Student Management queries.
 */
export async function ensureStudentManagementSchema(): Promise<void> {
  if (
    (process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL)) &&
    process.env.ENABLE_RUNTIME_SCHEMA_SYNC !== 'true'
  ) {
    return;
  }
  if (!globalThis.__edusphereStudentMgmtSchemaReady) {
    globalThis.__edusphereStudentMgmtSchemaReady = (async () => {
      await pool.query(
        'CREATE INDEX IF NOT EXISTS idx_users_role_name ON users (role, full_name)'
      );
    })().catch((err) => {
      globalThis.__edusphereStudentMgmtSchemaReady = undefined;
      throw err;
    });
  }
  return globalThis.__edusphereStudentMgmtSchemaReady;
}
