import { PoolClient } from 'pg';
import { pool } from './pool';

/**
 * Executes a callback inside a PostgreSQL transaction, committing on success
 * and rolling back automatically on error.
 */
export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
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
