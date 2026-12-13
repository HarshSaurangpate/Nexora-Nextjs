import { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '@/lib/db/pool';
import { AccountStatus, User, UserRole, UserWithPassword } from '@/types';
import { ensureAuthRbacSchema } from './rbac.schema';

export const authRepository = {
  async findByEmail(email: string): Promise<UserWithPassword | null> {
    await ensureAuthRbacSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM users WHERE email = ?',
      [email]
    );
    return (rows[0] as UserWithPassword | undefined) ?? null;
  },

  async findById(id: number): Promise<User | null> {
    await ensureAuthRbacSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, full_name, email, role, avatar_url, is_email_verified,
        account_status, token_version, created_by, approved_by, approved_at, status_reason,
        created_at, updated_at
       FROM users WHERE id = ?`,
      [id]
    );
    return (rows[0] as User | undefined) ?? null;
  },

  async create(userData: {
    full_name: string;
    email: string;
    password: string;
    role?: UserRole;
    is_email_verified?: boolean;
    account_status?: AccountStatus;
    created_by?: number | null;
    approved_by?: number | null;
    approved_at?: Date | null;
  }): Promise<User> {
    await ensureAuthRbacSchema();
    const {
      full_name,
      email,
      password,
      role = 'student',
      is_email_verified = true,
      account_status = 'ACTIVE',
      created_by = null,
      approved_by = null,
      approved_at = null,
    } = userData;

    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO users (
        full_name, email, password, role, is_email_verified,
        account_status, token_version, created_by, approved_by, approved_at
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      [
        full_name,
        email,
        password,
        role,
        is_email_verified ? 1 : 0,
        account_status,
        created_by,
        approved_by,
        approved_at,
      ]
    );

    return {
      id: result.insertId,
      full_name,
      email,
      role,
      avatar_url: null,
      is_email_verified: Boolean(is_email_verified),
      account_status,
      token_version: 1,
      created_by,
      approved_by,
      approved_at: approved_at ? approved_at.toISOString() : null,
    };
  },

  async updateProfile(
    id: number,
    data: { full_name?: string; email?: string; avatar_url?: string }
  ): Promise<User | null> {
    const fields: string[] = [];
    const values: unknown[] = [];

    if (data.full_name) {
      fields.push('full_name = ?');
      values.push(data.full_name);
    }
    if (data.email) {
      fields.push('email = ?');
      values.push(data.email);
    }
    if (data.avatar_url) {
      fields.push('avatar_url = ?');
      values.push(data.avatar_url);
    }

    if (fields.length === 0) return null;

    fields.push('updated_at = NOW()');
    values.push(id);

    await pool.query(
      `UPDATE users SET ${fields.join(', ')} WHERE id = ?`,
      values
    );

    return this.findById(id);
  },

  async updatePassword(id: number, hashedPassword: string): Promise<void> {
    await ensureAuthRbacSchema();
    await pool.query(
      'UPDATE users SET password = ?, token_version = token_version + 1, updated_at = NOW() WHERE id = ?',
      [hashedPassword, id]
    );
  },
};
