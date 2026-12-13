import { execute, queryOne } from '@/lib/db/pool';
import { EmailOtpRecord, OtpPurpose } from '@/types';

export const otpRepository = {
  async invalidateUnused(email: string, purpose: OtpPurpose): Promise<void> {
    await execute(
      'UPDATE email_otps SET used_at = NOW() WHERE email = $1 AND purpose = $2 AND used_at IS NULL',
      [email, purpose]
    );
  },

  async create(data: {
    email: string;
    purpose: OtpPurpose;
    otp_hash: string;
    expires_at: Date;
  }): Promise<number> {
    const inserted = await queryOne<{ id: number }>(
      'INSERT INTO email_otps (email, purpose, otp_hash, expires_at) VALUES ($1, $2, $3, $4) RETURNING id',
      [data.email, data.purpose, data.otp_hash, data.expires_at]
    );
    return Number(inserted!.id);
  },

  async deleteById(id: number): Promise<void> {
    await execute('DELETE FROM email_otps WHERE id = $1', [id]);
  },

  async findRecentWithinSeconds(
    email: string,
    purpose: OtpPurpose,
    seconds: number
  ): Promise<{ id: number; created_at: Date } | null> {
    return queryOne<{ id: number; created_at: Date }>(
      `SELECT id, created_at FROM email_otps
       WHERE email = $1 AND purpose = $2 AND used_at IS NULL
         AND created_at > NOW() - ($3 * INTERVAL '1 second')
       ORDER BY id DESC LIMIT 1`,
      [email, purpose, seconds]
    );
  },

  async findLatestActive(
    email: string,
    purpose: OtpPurpose
  ): Promise<EmailOtpRecord | null> {
    return queryOne<EmailOtpRecord>(
      `SELECT * FROM email_otps
       WHERE email = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > NOW()
       ORDER BY id DESC LIMIT 1`,
      [email, purpose]
    );
  },

  async incrementAttempts(id: number): Promise<void> {
    await execute(
      'UPDATE email_otps SET attempts = attempts + 1 WHERE id = $1',
      [id]
    );
  },

  async markVerified(id: number, verificationToken: string): Promise<void> {
    await execute(
      'UPDATE email_otps SET verified_at = NOW(), verification_token = $1 WHERE id = $2',
      [verificationToken, id]
    );
  },

  async findVerifiedByToken(
    email: string,
    purpose: OtpPurpose,
    verificationToken: string
  ): Promise<EmailOtpRecord | null> {
    return queryOne<EmailOtpRecord>(
      `SELECT * FROM email_otps
       WHERE email = $1 AND purpose = $2 AND verification_token = $3
         AND verified_at IS NOT NULL AND used_at IS NULL AND expires_at > NOW()
       ORDER BY id DESC LIMIT 1`,
      [email, purpose, verificationToken]
    );
  },

  async markUsed(id: number): Promise<void> {
    await execute('UPDATE email_otps SET used_at = NOW() WHERE id = $1', [id]);
  },
};
