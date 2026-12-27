import { PoolClient } from 'pg';
import { recordPoolWait } from '@/lib/observability/perf';
import { pool } from './pool';

/**
 * Executes a callback inside a PostgreSQL transaction, committing on success
 * and rolling back automatically on error.
 */
export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const waitStart = performance.now();
  const client = await pool.connect();
  recordPoolWait(performance.now() - waitStart);
  let destroyClient = false;
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Connection may be broken or aborted; destroy instead of returning to pool
      destroyClient = true;
    }
    throw err;
  } finally {
    client.release(destroyClient);
  }
}
