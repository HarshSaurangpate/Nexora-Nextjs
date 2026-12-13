'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'react-toastify';
import {
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  BookOpen,
  ShieldCheck,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import { validatePasswordStrength } from '@/lib/auth/password';
import PasswordRequirements from '@/components/common/PasswordRequirements';
import NexoraLogo from '@/components/common/NexoraLogo';

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    confirm_password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [verificationToken, setVerificationToken] = useState('');
  const [verifiedEmail, setVerifiedEmail] = useState('');
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const isEmailVerified =
    Boolean(verificationToken) &&
    verifiedEmail.toLowerCase() === form.email.trim().toLowerCase();

  const handleEmailChange = (value: string) => {
    setForm({ ...form, email: value });
    if (
      verifiedEmail &&
      value.trim().toLowerCase() !== verifiedEmail.toLowerCase()
    ) {
      setVerificationToken('');
      setVerifiedEmail('');
      setOtpSent(false);
      setOtp('');
    }
  };

  const handleSendOtp = async () => {
    const trimmedEmail = form.email.trim();
    if (!trimmedEmail) {
      toast.error('Please enter your email address first');
      return;
    }
    setSendingOtp(true);
    try {
      const res = await apiClient.post('/auth/register/send-otp', {
        email: trimmedEmail,
      });
      toast.success(res.message || 'Verification code sent to your email');
      setOtpSent(true);
      setCooldown(60);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to send verification code'));
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    const trimmedEmail = form.email.trim();
    if (!/^\d{6}$/.test(otp.trim())) {
      toast.error('Please enter the 6-digit verification code');
      return;
    }
    setVerifyingOtp(true);
    try {
      const res = await apiClient.post<{
        verified: boolean;
        verification_token: string;
      }>('/auth/register/verify-otp', {
        email: trimmedEmail,
        otp: otp.trim(),
      });
      if (res.success && res.data?.verification_token) {
        setVerificationToken(res.data.verification_token);
        setVerifiedEmail(trimmedEmail);
        toast.success('Email verified! You can now create your account.');
      }
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Invalid or expired verification code')
      );
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEmailVerified) {
      toast.error('Please verify your email with the OTP code first');
      return;
    }
    if (form.full_name.trim().length < 2) {
      toast.error('Full name must be at least 2 characters');
      return;
    }
    const pwdCheck = validatePasswordStrength(form.password);
    if (!pwdCheck.valid) {
      toast.error(pwdCheck.message);
      return;
    }
    if (form.password !== form.confirm_password) {
      toast.error('Passwords do not match');
      return;
    }

    setSubmitting(true);
    try {
      const res = await register({
        ...form,
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        verification_token: verificationToken,
      });
      toast.success('Student account created successfully!');
      const role = res.data?.user?.role;
      router.replace(
        role === 'admin'
          ? '/admin/teachers'
          : role === 'teacher'
            ? '/teacher/select-course'
            : '/student/select-course'
      );
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Registration failed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[var(--nx-bg-primary)] text-[var(--nx-text-primary)] relative flex items-center justify-center p-4 py-8 pb-safe overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.14),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(34,211,238,0.08),transparent_50%)]"
      />
      <div className="w-full max-w-md relative z-10">
        <div className="text-center mb-7">
          <div className="flex justify-center mb-3">
            <NexoraLogo size="md" showTagline />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--nx-text-primary)]">
            Create your NEXORA account
          </h1>
          <p className="text-sm text-[var(--nx-text-secondary)] mt-1">
            An intelligent learning ecosystem powered by AI.
          </p>
        </div>

        <div className="bg-[var(--nx-card)] rounded-2xl shadow-2xl border border-[var(--nx-border)] p-5 sm:p-8">
          <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-[#8B5CF6]/10 border border-[#8B5CF6]/25 flex items-center gap-2.5 text-xs text-[var(--nx-text-secondary)]">
            <BookOpen className="w-4 h-4 shrink-0 text-[#22D3EE]" />
            <span>
              Public sign-up creates <strong className="text-[var(--nx-text-primary)]">Student</strong> accounts only.
              Teacher accounts are provisioned and approved by an Administrator.
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">

            <div>
              <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1.5">
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={form.full_name}
                  onChange={(e) =>
                    setForm({ ...form, full_name: e.target.value })
                  }
                  placeholder="Alex Johnson"
                  className="w-full pl-10 pr-4 py-2.5 nx-input text-sm"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm font-medium text-[var(--nx-text-secondary)]">
                  Email Address
                </label>
                {isEmailVerified && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#10B981]">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Verified
                  </span>
                )}
              </div>
              <div className="flex flex-col min-[420px]:flex-row gap-2">
                <div className="relative flex-1 min-w-0">
                  <Mail className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => handleEmailChange(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full pl-10 pr-3 py-2.5 nx-input text-sm"
                  />
                </div>
                {!isEmailVerified && (
                  <button
                    type="button"
                    onClick={handleSendOtp}
                    disabled={sendingOtp || cooldown > 0 || !form.email.trim()}
                    className="px-3.5 min-h-11 rounded-xl bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 border border-[#8B5CF6]/30 text-[#A78BFA] text-xs font-semibold whitespace-nowrap disabled:opacity-50 transition-colors shrink-0"
                  >
                    {sendingOtp
                      ? 'Sending...'
                      : cooldown > 0
                        ? `Resend (${cooldown}s)`
                        : otpSent
                          ? 'Resend OTP'
                          : 'Send OTP'}
                  </button>
                )}
              </div>
            </div>

            {otpSent && !isEmailVerified && (
              <div className="p-3.5 rounded-xl bg-[#22D3EE]/10 border border-[#22D3EE]/25 space-y-2.5">
                <p className="text-xs text-[var(--nx-text-secondary)] break-words">
                  Enter the 6-digit verification code sent to{' '}
                  <strong className="text-[var(--nx-text-primary)]">{form.email.trim()}</strong>
                </p>
                <div className="flex flex-col min-[380px]:flex-row gap-2">
                  <div className="relative flex-1 min-w-0">
                    <KeyRound className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                      placeholder="6-digit OTP"
                      className="w-full pl-9 pr-3 py-2.5 nx-input text-sm tracking-widest font-semibold"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleVerifyOtp}
                    disabled={verifyingOtp || otp.length !== 6}
                    className="px-4 min-h-11 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold disabled:opacity-50 transition-colors shrink-0"
                  >
                    {verifyingOtp ? 'Verifying...' : 'Verify OTP'}
                  </button>
                </div>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={form.password}
                  onChange={(e) =>
                    setForm({ ...form, password: e.target.value })
                  }
                  placeholder="Min 8 chars, number & special char"
                  className="w-full pl-10 pr-10 py-2.5 nx-input text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] p-1"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              <PasswordRequirements password={form.password} />
            </div>

            <div>
              <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1.5">
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={form.confirm_password}
                  onChange={(e) =>
                    setForm({ ...form, confirm_password: e.target.value })
                  }
                  placeholder="Repeat password"
                  className="w-full pl-10 pr-4 py-2.5 nx-input text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !isEmailVerified}
              className="w-full min-h-11 px-4 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-50 mt-2"
            >
              {submitting
                ? 'Creating Account...'
                : isEmailVerified
                  ? 'Create Account'
                  : 'Verify Email to Create Account'}
            </button>
          </form>

          <p className="text-center text-sm text-[var(--nx-text-secondary)] mt-6">
            Already have an account?{' '}
            <Link
              href="/login"
              className="font-semibold text-[#A78BFA] hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
