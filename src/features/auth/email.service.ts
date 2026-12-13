import nodemailer from 'nodemailer';
import { AppError } from '@/lib/api/error-handler';
import { OtpPurpose } from '@/types';

const PURPOSE_META: Record<
  OtpPurpose,
  { subject: string; heading: string; description: string }
> = {
  register: {
    subject: 'NEXORA — Verify Your Email Address',
    heading: 'Verify your email to complete registration',
    description:
      'Use the one-time verification code below to verify your email address and create your NEXORA account.',
  },
  update_password: {
    subject: 'NEXORA — Password Update Verification Code',
    heading: 'Confirm your password update',
    description:
      'Use the one-time verification code below to authorize changing your NEXORA account password.',
  },
  forgot_password: {
    subject: 'NEXORA — Password Reset Verification Code',
    heading: 'Reset your NEXORA password',
    description:
      'Use the one-time verification code below to verify your identity and reset your password.',
  },
};

export const emailService = {
  isConfigured(): boolean {
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    if (!user || !pass) return false;
    if (
      user === 'your_email@gmail.com' ||
      pass === 'your_smtp_app_password'
    ) {
      return false;
    }
    return true;
  },

  createTransporter() {
    if (!this.isConfigured()) {
      throw new AppError(
        'Email service is not configured. Please set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS in .env',
        503
      );
    }

    const port = parseInt(process.env.SMTP_PORT || '587', 10);
    const secure = process.env.SMTP_SECURE === 'true' || port === 465;
    const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
    const user = process.env.SMTP_USER!.trim();
    const rawPass = process.env.SMTP_PASS!;
    const pass = host.includes('gmail')
      ? rawPass.replace(/\s+/g, '')
      : rawPass.trim();

    return nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    });
  },

  async sendOtpEmail(params: {
    to: string;
    otp: string;
    purpose: OtpPurpose;
    expiresMinutes?: number;
  }): Promise<void> {
    const { to, otp, purpose, expiresMinutes = 10 } = params;
    const meta = PURPOSE_META[purpose] || PURPOSE_META.register;
    const transporter = this.createTransporter();
    const from =
      process.env.SMTP_FROM || `"NEXORA" <${process.env.SMTP_USER}>`;

    const html = `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #0B1020; border-radius: 16px;">
        <div style="background: #151D32; border: 1px solid #26324A; border-radius: 14px; padding: 28px;">
          <div style="margin: 0 0 14px;">
            <span style="display: inline-block; font-size: 20px; font-weight: 800; letter-spacing: 0.08em; color: #F8FAFC;">NEXORA</span>
            <span style="display: block; font-size: 11px; color: #22D3EE; margin-top: 2px;">Learn Beyond Boundaries.</span>
          </div>
          <p style="margin: 0 0 12px; color: #F8FAFC; font-size: 15px; font-weight: 600;">${meta.heading}</p>
          <p style="margin: 0 0 20px; color: #94A3B8; font-size: 14px; line-height: 1.6;">${meta.description}</p>
          <div style="background: #1B2740; border: 1px dashed #22D3EE; border-radius: 12px; padding: 16px; text-align: center; margin-bottom: 20px;">
            <span style="font-size: 30px; font-weight: 700; letter-spacing: 8px; color: #F8FAFC;">${otp}</span>
          </div>
          <p style="margin: 0 0 14px; color: #94A3B8; font-size: 12px; line-height: 1.5;">
            This code expires in <strong style="color: #22D3EE;">${expiresMinutes} minutes</strong>. If you did not request this, you can safely ignore this email.
          </p>
          <p style="margin: 0; border-top: 1px solid #26324A; padding-top: 12px; color: #64748B; font-size: 11px;">
            NEXORA — An intelligent learning ecosystem powered by AI.
          </p>
        </div>
      </div>
    `;

    const text = `${meta.heading}\n\n${meta.description}\n\nYour verification code: ${otp}\n\nThis code expires in ${expiresMinutes} minutes.`;

    try {
      await transporter.sendMail({
        from,
        to,
        subject: meta.subject,
        text,
        html,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown SMTP error';
      throw new AppError(`Failed to send verification email: ${msg}`, 502);
    }
  },
};
