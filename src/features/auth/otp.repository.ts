import { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '@/lib/db/pool';
import { EmailOtpRecord, OtpPurpose } from '@/types';

export const otpRepository = {
  async invalidateUnused(email: string, purpose: OtpPurpose): Promise<void> {
    await pool.query(
      'UPDATE email_otps SET used_at = NOW() WHERE email = ? AND purpose = ? AND used_at IS NULL',
      [email, purpose]
    );
  },

  async create(data: {
    email: string;
    purpose: OtpPurpose;
    otp_hash: string;
    expires_at: Date;
  }): Promise<number> {
    const [result] = await pool.query<ResultSetHeader>(
      'INSERT INTO email_otps (email, purpose, otp_hash, expires_at) VALUES (?, ?, ?, ?)',
      [data.email, data.purpose, data.otp_hash, data.expires_at]
    );
    return result.insertId;
  },

  async deleteById(id: number): Promise<void> {
    await pool.query('DELETE FROM email_otps WHERE id = ?', [id]);
  },

  async findRecentWithinSeconds(
    email: string,
    purpose: OtpPurpose,
    seconds: number
  ): Promise<{ id: number; created_at: Date } | null> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, created_at FROM email_otps
       WHERE email = ? AND purpose = ? AND used_at IS NULL
         AND created_at > DATE_SUB(NOW(), INTERVAL ? SECOND)
       ORDER BY id DESC LIMIT 1`,
      [email, purpose, seconds]
    );
    return (rows[0] as { id: number; created_at: Date } | undefined) ?? null;
  },

  async findLatestActive(
    email: string,
    purpose: OtpPurpose
  ): Promise<EmailOtpRecord | null> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT * FROM email_otps
       WHERE email = ? AND purpose = ? AND used_at IS NULL AND expires_at > NOW()
       ORDER BY id DESC LIMIT 1`,
      [email, purpose]
    );
    return (rows[0] as EmailOtpRecord | undefined) ?? null;
  },

  async incrementAttempts(id: number): Promise<void> {
    await pool.query(
      'UPDATE email_otps SET attempts = attempts + 1 WHERE id = ?',
      [id]
    );
  },

  async markVerified(id: number, verificationToken: string): Promise<void> {
    await pool.query(
      'UPDATE email_otps SET verified_at = NOW(), verification_token = ? WHERE id = ?',
      [verificationToken, id]
    );
  },

  async findVerifiedByToken(
    email: string,
    purpose: OtpPurpose,
    verificationToken: string
  ): Promise<EmailOtpRecord | null> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT * FROM email_otps
       WHERE email = ? AND purpose = ? AND verification_token = ?
         AND verified_at IS NOT NULL AND used_at IS NULL AND expires_at > NOW()
       ORDER BY id DESC LIMIT 1`,
      [email, purpose, verificationToken]
    );
    return (rows[0] as EmailOtpRecord | undefined) ?? null;
  },

  async markUsed(id: number): Promise<void> {
    await pool.query('UPDATE email_otps SET used_at = NOW() WHERE id = ?', [id]);
  },
};
