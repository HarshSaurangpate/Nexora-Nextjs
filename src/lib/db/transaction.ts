import { PoolConnection } from 'mysql2/promise';
import { pool } from './pool';

/**
 * Executes a callback inside a MySQL transaction, committing on success
 * and rolling back automatically on error.
 */
export async function withTransaction<T>(
  fn: (connection: PoolConnection) => Promise<T>
): Promise<T> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await fn(connection);
    await connection.commit();
    return result;
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}
