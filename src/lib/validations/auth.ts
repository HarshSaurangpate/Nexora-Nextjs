import { z } from 'zod';
import { validatePasswordStrength } from '@/lib/auth/password';

const emailSchema = z
  .string()
  .trim()
  .min(1, 'Email is required')
  .email('Please provide a valid email')
  .transform((v) => v.toLowerCase());

const strongPasswordSchema = z
  .string()
  .min(1, 'Password is required')
  .superRefine((val, ctx) => {
    const check = validatePasswordStrength(val);
    if (!check.valid && check.message) {
      ctx.addIssue({ code: 'custom', message: check.message });
    }
  });

const otpSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Verification code must be 6 digits');

export const emailOnlySchema = z.object({
  email: emailSchema,
});

export const verifyOtpSchema = z.object({
  email: emailSchema,
  otp: otpSchema,
});

export const registerSchema = z
  .object({
    full_name: z
      .string()
      .trim()
      .min(2, 'Full name must be between 2 and 100 characters')
      .max(100, 'Full name must be between 2 and 100 characters'),
    email: emailSchema,
    password: strongPasswordSchema,
    confirm_password: z.string().min(1, 'Confirm password is required'),
    // Accepted only to ignore/override cleanly; public signup NEVER creates teacher or admin accounts.
    role: z.unknown().optional(),
    verification_token: z.string().optional(),
    otp: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirm_password) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirm_password'],
        message: 'Passwords do not match',
      });
    }
    if (!data.verification_token && !data.otp) {
      ctx.addIssue({
        code: 'custom',
        path: ['verification_token'],
        message: 'Email verification is required',
      });
    }
  })
  .transform((data) => ({
    ...data,
    role: 'student' as const,
  }));

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

export const updateProfileSchema = z
  .object({
    full_name: z
      .string()
      .trim()
      .min(2, 'Full name must be between 2 and 100 characters')
      .max(100, 'Full name must be between 2 and 100 characters')
      .optional(),
    email: emailSchema.optional(),
  })
  .strict();

export const adminCreateTeacherSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, 'Full name must be between 2 and 100 characters')
    .max(100, 'Full name must be between 2 and 100 characters'),
  email: emailSchema,
  password: strongPasswordSchema.optional(),
  mode: z.enum(['create', 'invite']).optional().default('create'),
  account_status: z.enum(['ACTIVE', 'PENDING']).optional().default('ACTIVE'),
  course_ids: z.array(z.coerce.number().int().positive()).optional().default([]),
});

export const adminTeacherActionSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export const adminAssignCoursesSchema = z.object({
  course_ids: z.array(z.coerce.number().int().positive()),
});

export const changePasswordSchema = z.object({
  current_password: z.string().min(1, 'Current password is required'),
  new_password: strongPasswordSchema,
  otp: otpSchema,
});

export const resetPasswordSchema = z
  .object({
    email: emailSchema,
    new_password: strongPasswordSchema,
    confirm_password: z.string().min(1, 'Confirm password is required'),
    reset_token: z.string().optional(),
    otp: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.new_password !== data.confirm_password) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirm_password'],
        message: 'Passwords do not match',
      });
    }
    if (!data.reset_token && !data.otp) {
      ctx.addIssue({
        code: 'custom',
        path: ['reset_token'],
        message: 'Email OTP verification is required',
      });
    }
  });
