import crypto from 'node:crypto';
import { AppError } from '@/lib/api/error-handler';
import {
  generateToken,
  getJwtSecret,
  signShortLivedToken,
  verifyToken,
} from '@/lib/auth/jwt';
import {
  comparePassword,
  hashPassword,
  validatePasswordStrength,
} from '@/lib/auth/password';
import { EmailOtpRecord, OtpPurpose, User, UserRole } from '@/types';
import { authRepository } from './auth.repository';
import { otpRepository } from './otp.repository';
import { emailService } from './email.service';

const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_SECONDS = 60;

export const authService = {
  getOtpExpiryMinutes(): number {
    const mins = parseInt(process.env.OTP_EXPIRES_MINUTES || '10', 10);
    return Number.isFinite(mins) && mins > 0 ? mins : 10;
  },

  hashOtp(email: string, purpose: OtpPurpose, otp: string): string {
    return crypto
      .createHmac('sha256', getJwtSecret())
      .update(`${email.toLowerCase()}:${purpose}:${String(otp).trim()}`)
      .digest('hex');
  },

  verifyOtpHash(
    email: string,
    purpose: OtpPurpose,
    otp: string,
    expectedHash: string
  ): boolean {
    const candidate = this.hashOtp(email, purpose, otp);
    const a = Buffer.from(candidate, 'hex');
    const b = Buffer.from(expectedHash, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  },

  generateOtpCode(): string {
    return crypto.randomInt(100000, 1000000).toString();
  },

  async issueOtp(email: string, purpose: OtpPurpose) {
    const normalizedEmail = email.toLowerCase().trim();
    const recent = await otpRepository.findRecentWithinSeconds(
      normalizedEmail,
      purpose,
      OTP_RESEND_COOLDOWN_SECONDS
    );
    if (recent) {
      throw new AppError(
        `Please wait ${OTP_RESEND_COOLDOWN_SECONDS} seconds before requesting a new verification code.`,
        429
      );
    }

    const otp = this.generateOtpCode();
    const otpHash = this.hashOtp(normalizedEmail, purpose, otp);
    const expiresMinutes = this.getOtpExpiryMinutes();
    const expiresAt = new Date(Date.now() + expiresMinutes * 60 * 1000);

    await otpRepository.invalidateUnused(normalizedEmail, purpose);
    const otpId = await otpRepository.create({
      email: normalizedEmail,
      purpose,
      otp_hash: otpHash,
      expires_at: expiresAt,
    });

    try {
      await emailService.sendOtpEmail({
        to: normalizedEmail,
        otp,
        purpose,
        expiresMinutes,
      });
    } catch (err) {
      await otpRepository.deleteById(otpId);
      throw err;
    }

    return {
      email: normalizedEmail,
      expires_in_minutes: expiresMinutes,
    };
  },

  async verifyOtpCode(
    email: string,
    purpose: OtpPurpose,
    otp: string
  ): Promise<{ record: EmailOtpRecord; token: string }> {
    const normalizedEmail = email.toLowerCase().trim();
    const record = await otpRepository.findLatestActive(normalizedEmail, purpose);
    if (!record) {
      throw new AppError(
        'Verification code is invalid or has expired. Please request a new one.',
        400
      );
    }

    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      await otpRepository.markUsed(record.id);
      throw new AppError(
        'Too many failed attempts. Please request a new verification code.',
        429
      );
    }

    const matches = this.verifyOtpHash(
      normalizedEmail,
      purpose,
      otp,
      record.otp_hash
    );
    if (!matches) {
      await otpRepository.incrementAttempts(record.id);
      const remaining = Math.max(0, OTP_MAX_ATTEMPTS - (record.attempts + 1));
      throw new AppError(
        remaining > 0
          ? `Invalid verification code. ${remaining} attempt(s) remaining.`
          : 'Too many failed attempts. Please request a new verification code.',
        400
      );
    }

    const token = signShortLivedToken(
      {
        email: normalizedEmail,
        purpose,
        otpId: record.id,
      },
      '15m'
    );
    await otpRepository.markVerified(record.id, token);

    return { record, token };
  },

  async consumeVerificationToken(
    email: string,
    purpose: OtpPurpose,
    verificationToken: string
  ): Promise<EmailOtpRecord> {
    const normalizedEmail = email.toLowerCase().trim();
    let decoded: { email: string; purpose: OtpPurpose; otpId: number };
    try {
      decoded = verifyToken<{ email: string; purpose: OtpPurpose; otpId: number }>(
        verificationToken
      );
    } catch {
      throw new AppError(
        'Email verification token is invalid or expired. Please verify your email again.',
        400
      );
    }

    if (decoded.email !== normalizedEmail || decoded.purpose !== purpose) {
      throw new AppError(
        'Verification token does not match this email or action.',
        400
      );
    }

    const record = await otpRepository.findVerifiedByToken(
      normalizedEmail,
      purpose,
      verificationToken
    );
    if (!record || record.id !== decoded.otpId) {
      throw new AppError(
        'Email verification has expired or was already used. Please verify again.',
        400
      );
    }

    return record;
  },

  async sendRegistrationOtp(email: string) {
    const existingUser = await authRepository.findByEmail(email);
    if (existingUser) {
      throw new AppError('Email already registered', 409);
    }
    return this.issueOtp(email, 'register');
  },

  async verifyRegistrationOtp(email: string, otp: string) {
    const { token } = await this.verifyOtpCode(email, 'register', otp);
    return { verified: true, verification_token: token };
  },

  async register(userData: {
    full_name: string;
    email: string;
    password: string;
    role?: UserRole;
    verification_token?: string;
    otp?: string;
  }): Promise<{ user: User; token: string }> {
    const strength = validatePasswordStrength(userData.password);
    if (!strength.valid) {
      throw new AppError(strength.message || 'Invalid password', 400);
    }

    const existingUser = await authRepository.findByEmail(userData.email);
    if (existingUser) {
      throw new AppError('Email already registered', 409);
    }

    let otpRecord: EmailOtpRecord;
    if (userData.verification_token) {
      otpRecord = await this.consumeVerificationToken(
        userData.email,
        'register',
        userData.verification_token
      );
    } else if (userData.otp) {
      const { record } = await this.verifyOtpCode(
        userData.email,
        'register',
        userData.otp
      );
      otpRecord = record;
    } else {
      throw new AppError(
        'Email verification is required before registering.',
        400
      );
    }

    // Security invariant: public registration ALWAYS creates an ACTIVE student account.
    // Any client-supplied role (e.g. teacher/admin) is completely ignored.
    const hashedPassword = await hashPassword(userData.password);
    const user = await authRepository.create({
      full_name: userData.full_name,
      email: userData.email,
      password: hashedPassword,
      role: 'student',
      is_email_verified: true,
      account_status: 'ACTIVE',
    });

    await otpRepository.markUsed(otpRecord.id);

    const token = generateToken({
      id: user.id,
      email: user.email,
      role: 'student',
      token_version: user.token_version ?? 1,
    });
    return { user, token };
  },

  async login(
    email: string,
    password: string
  ): Promise<{ user: User; token: string }> {
    const user = await authRepository.findByEmail(email);
    if (!user) {
      throw new AppError('Invalid email or password', 401);
    }

    const isMatch = await comparePassword(password, user.password);
    if (!isMatch) {
      throw new AppError('Invalid email or password', 401);
    }

    const accountStatus = user.account_status ?? 'ACTIVE';
    if (accountStatus === 'PENDING') {
      throw new AppError(
        'Your teacher account is pending administrator approval.',
        403
      );
    }
    if (accountStatus === 'SUSPENDED') {
      throw new AppError(
        user.status_reason
          ? `Your account has been suspended: ${user.status_reason}`
          : 'Your account has been suspended. Please contact an administrator.',
        403
      );
    }
    if (accountStatus === 'REJECTED') {
      throw new AppError(
        user.status_reason
          ? `Your account application was rejected: ${user.status_reason}`
          : 'Your account application was rejected. Please contact an administrator.',
        403
      );
    }

    const token = generateToken({
      id: user.id,
      email: user.email,
      role: user.role,
      token_version: user.token_version ?? 1,
    });
    const { password: _removed, ...userWithoutPassword } = user;
    void _removed;
    return { user: userWithoutPassword, token };
  },

  async getProfile(userId: number): Promise<User> {
    const user = await authRepository.findById(userId);
    if (!user) {
      throw new AppError('User not found', 404);
    }
    return user;
  },

  async updateProfile(
    userId: number,
    data: { full_name?: string; email?: string; avatar_url?: string }
  ): Promise<User> {
    if (data.email) {
      const existingUser = await authRepository.findByEmail(data.email);
      if (existingUser && existingUser.id !== userId) {
        throw new AppError('Email already in use by another account', 409);
      }
    }

    const updatedUser = await authRepository.updateProfile(userId, data);
    if (!updatedUser) {
      throw new AppError('No fields to update', 400);
    }
    return updatedUser;
  },

  async sendUpdatePasswordOtp(userId: number) {
    const user = await authRepository.findById(userId);
    if (!user) {
      throw new AppError('User not found', 404);
    }
    return this.issueOtp(user.email, 'update_password');
  },

  async changePassword(
    userId: number,
    currentPassword: string,
    newPassword: string,
    otp: string
  ): Promise<boolean> {
    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      throw new AppError(strength.message || 'Invalid password', 400);
    }

    const user = await authRepository.findById(userId);
    if (!user) {
      throw new AppError('User not found', 404);
    }
    const fullUser = await authRepository.findByEmail(user.email);
    if (!fullUser) {
      throw new AppError('User not found', 404);
    }

    const isMatch = await comparePassword(currentPassword, fullUser.password);
    if (!isMatch) {
      throw new AppError('Current password is incorrect', 400);
    }

    const { record } = await this.verifyOtpCode(
      user.email,
      'update_password',
      otp
    );
    const hashed = await hashPassword(newPassword);
    await authRepository.updatePassword(userId, hashed);
    await otpRepository.markUsed(record.id);
    return true;
  },

  async sendForgotPasswordOtp(email: string) {
    const user = await authRepository.findByEmail(email);
    if (!user) {
      throw new AppError('No account found with this email address', 404);
    }
    return this.issueOtp(user.email, 'forgot_password');
  },

  async verifyForgotPasswordOtp(email: string, otp: string) {
    const { token } = await this.verifyOtpCode(email, 'forgot_password', otp);
    return { verified: true, reset_token: token };
  },

  async resetForgotPassword(params: {
    email: string;
    reset_token?: string;
    otp?: string;
    new_password: string;
  }): Promise<boolean> {
    const { email, reset_token, otp, new_password } = params;
    const strength = validatePasswordStrength(new_password);
    if (!strength.valid) {
      throw new AppError(strength.message || 'Invalid password', 400);
    }

    const user = await authRepository.findByEmail(email);
    if (!user) {
      throw new AppError('No account found with this email address', 404);
    }

    let otpRecord: EmailOtpRecord;
    if (reset_token) {
      otpRecord = await this.consumeVerificationToken(
        user.email,
        'forgot_password',
        reset_token
      );
    } else if (otp) {
      const { record } = await this.verifyOtpCode(
        user.email,
        'forgot_password',
        otp
      );
      otpRecord = record;
    } else {
      throw new AppError(
        'Email OTP verification is required to reset your password.',
        400
      );
    }

    const hashed = await hashPassword(new_password);
    await authRepository.updatePassword(user.id, hashed);
    await otpRepository.markUsed(otpRecord.id);
    return true;
  },
};
