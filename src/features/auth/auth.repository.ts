import { execute, queryOne } from '@/lib/db/pool';
import { invalidateAuthUserCache } from '@/lib/auth/session-cache';
import { AccountStatus, User, UserRole, UserWithPassword } from '@/types';
import { ensureAuthRbacSchema } from './rbac.schema';

export const authRepository = {
  async findByEmail(email: string): Promise<UserWithPassword | null> {
    await ensureAuthRbacSchema();
    return queryOne<UserWithPassword>(
      'SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
      [email]
    );
  },

  async findById(id: number): Promise<User | null> {
    await ensureAuthRbacSchema();
    return queryOne<User>(
      `SELECT id, full_name, email, role, avatar_url, is_email_verified,
        account_status, token_version, created_by, approved_by, approved_at, status_reason,
        created_at, updated_at
       FROM users WHERE id = $1`,
      [id]
    );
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

    const inserted = await queryOne<{ id: number }>(
      `INSERT INTO users (
        full_name, email, password, role, is_email_verified,
        account_status, token_version, created_by, approved_by, approved_at
      ) VALUES ($1, $2, $3, $4, $5, $6, 1, $7, $8, $9)
      RETURNING id`,
      [
        full_name,
        email,
        password,
        role,
        Boolean(is_email_verified),
        account_status,
        created_by,
        approved_by,
        approved_at,
      ]
    );

    return {
      id: Number(inserted!.id),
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
      values.push(data.full_name);
      fields.push(`full_name = $${values.length}`);
    }
    if (data.email) {
      values.push(data.email);
      fields.push(`email = $${values.length}`);
    }
    if (data.avatar_url) {
      values.push(data.avatar_url);
      fields.push(`avatar_url = $${values.length}`);
    }

    if (fields.length === 0) return null;

    fields.push('updated_at = NOW()');
    values.push(id);

    await execute(
      `UPDATE users SET ${fields.join(', ')} WHERE id = $${values.length}`,
      values
    );

    invalidateAuthUserCache(id);
    return this.findById(id);
  },

  async updatePassword(id: number, hashedPassword: string): Promise<void> {
    await ensureAuthRbacSchema();
    await execute(
      'UPDATE users SET password = $1, token_version = token_version + 1, updated_at = NOW() WHERE id = $2',
      [hashedPassword, id]
    );
    invalidateAuthUserCache(id);
  },
};
