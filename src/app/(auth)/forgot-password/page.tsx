'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'react-toastify';
import {
  Mail,
  KeyRound,
  Lock,
  Eye,
  EyeOff,
  ArrowLeft,
  ShieldCheck,
} from 'lucide-react';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import { validatePasswordStrength } from '@/lib/auth/password';
import PasswordRequirements from '@/components/common/PasswordRequirements';
import NexoraLogo from '@/components/common/NexoraLogo';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [passwords, setPasswords] = useState({
    new_password: '',
    confirm_password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleSendOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      toast.error('Please enter your email address');
      return;
    }
    setLoading(true);
    try {
      const res = await apiClient.post('/auth/forgot-password/send-otp', {
        email: trimmed,
      });
      toast.success(res.message || 'Verification code sent to your email');
      setStep(2);
      setCooldown(60);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to send reset code'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) {
      toast.error('Please enter the 6-digit verification code');
      return;
    }
    setLoading(true);
    try {
      const res = await apiClient.post<{
        verified: boolean;
        reset_token: string;
      }>('/auth/forgot-password/verify-otp', {
        email: email.trim(),
        otp: otp.trim(),
      });
      if (res.success && res.data?.reset_token) {
        setResetToken(res.data.reset_token);
        toast.success('Email verified! Choose your new password.');
        setStep(3);
      }
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Invalid or expired verification code')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const pwdCheck = validatePasswordStrength(passwords.new_password);
    if (!pwdCheck.valid) {
      toast.error(pwdCheck.message);
      return;
    }
    if (passwords.new_password !== passwords.confirm_password) {
      toast.error('Passwords do not match');
      return;
    }
    setLoading(true);
    try {
      await apiClient.post('/auth/forgot-password/reset', {
        email: email.trim(),
        reset_token: resetToken,
        new_password: passwords.new_password,
        confirm_password: passwords.confirm_password,
      });
      toast.success('Password reset successfully! Please sign in.');
      router.replace('/login');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to reset password'));
    } finally {
      setLoading(false);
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
          <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">
            Reset Password
          </h1>
          <p className="text-sm text-[var(--nx-text-secondary)] mt-1 break-words">
            {step === 1 &&
              'Enter your registered email to receive a verification code'}
            {step === 2 && `Enter the 6-digit OTP sent to ${email.trim()}`}
            {step === 3 && 'Create a strong new password for your account'}
          </p>
        </div>

        <div className="bg-[var(--nx-card)] rounded-2xl shadow-2xl border border-[var(--nx-border)] p-5 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-6 text-xs font-semibold">
            {[
              { n: 1, label: 'Email' },
              { n: 2, label: 'Verify OTP' },
              { n: 3, label: 'New Password' },
            ].map((item) => (
              <div
                key={item.n}
                className={`flex items-center gap-1.5 ${
                  step >= item.n ? 'text-[#A78BFA]' : 'text-[var(--nx-text-secondary)]'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] ${
                    step > item.n
                      ? 'bg-[#10B981] text-white'
                      : step === item.n
                        ? 'bg-[#8B5CF6] text-white'
                        : 'bg-[var(--nx-elevated)] text-[var(--nx-text-secondary)] border border-[var(--nx-border)]'
                  }`}
                >
                  {step > item.n ? '✓' : item.n}
                </span>
                <span>{item.label}</span>
              </div>
            ))}
          </div>

          {step === 1 && (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full pl-10 pr-4 py-2.5 nx-input text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-11 px-4 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-60"
              >
                {loading ? 'Sending Code...' : 'Send Verification Code'}
              </button>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-medium text-[var(--nx-text-secondary)]">
                    6-Digit Verification Code
                  </label>
                  <button
                    type="button"
                    onClick={() => handleSendOtp()}
                    disabled={loading || cooldown > 0}
                    className="text-xs font-semibold text-[#22D3EE] hover:underline disabled:text-[var(--nx-text-secondary)]"
                  >
                    {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
                  </button>
                </div>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    className="w-full pl-10 pr-4 py-2.5 nx-input text-sm tracking-widest font-semibold"
                  />
                </div>
              </div>
              <div className="flex flex-col-reverse min-[380px]:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setOtp('');
                  }}
                  className="px-4 min-h-11 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-elevated)] text-sm font-medium text-[var(--nx-text-primary)] hover:border-[#8B5CF6]/50"
                >
                  Change Email
                </button>
                <button
                  type="submit"
                  disabled={loading || otp.length !== 6}
                  className="flex-1 min-h-11 px-4 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-60"
                >
                  {loading ? 'Verifying...' : 'Verify Code'}
                </button>
              </div>
            </form>
          )}

          {step === 3 && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-[#10B981] text-xs font-medium">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Email verified: {email.trim()}
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={passwords.new_password}
                    onChange={(e) =>
                      setPasswords({
                        ...passwords,
                        new_password: e.target.value,
                      })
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
                <PasswordRequirements password={passwords.new_password} />
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1.5">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={passwords.confirm_password}
                    onChange={(e) =>
                      setPasswords({
                        ...passwords,
                        confirm_password: e.target.value,
                      })
                    }
                    placeholder="Repeat new password"
                    className="w-full pl-10 pr-4 py-2.5 nx-input text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-11 px-4 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-60"
              >
                {loading ? 'Resetting Password...' : 'Reset Password'}
              </button>
            </form>
          )}

          <div className="mt-6 text-center">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--nx-text-secondary)] hover:text-[#A78BFA]"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
