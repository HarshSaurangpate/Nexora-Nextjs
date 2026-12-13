'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'react-toastify';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { extractErrorMessage } from '@/lib/api/client';
import InstallButton from '@/components/pwa/InstallButton';
import NexoraLogo from '@/components/common/NexoraLogo';

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();

  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.email.trim() || !form.password) {
      toast.error('Please enter your email and password');
      return;
    }

    setSubmitting(true);
    try {
      const res = await login(form.email.trim(), form.password);
      toast.success('Welcome back!');
      const role = res.data?.user?.role;
      router.replace(
        role === 'admin'
          ? '/admin/teachers'
          : role === 'teacher'
            ? '/teacher/select-course'
            : '/student/select-course'
      );
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Invalid credentials'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[var(--nx-bg-primary)] text-[var(--nx-text-primary)] relative flex items-center justify-center p-4 py-8 pb-safe overflow-hidden">
      {/* Subtle dark ambient accent */}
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
            Welcome back
          </h1>
          <p className="text-sm text-[var(--nx-text-secondary)] mt-1">
            An intelligent learning ecosystem powered by AI.
          </p>
        </div>

        <div className="bg-[var(--nx-card)] rounded-2xl shadow-2xl border border-[var(--nx-border)] p-5 sm:p-8">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="you@example.com"
                  className="w-full pl-10 pr-4 py-2.5 nx-input text-sm"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm font-medium text-[var(--nx-text-secondary)]">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-semibold text-[#22D3EE] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={form.password}
                  onChange={(e) =>
                    setForm({ ...form, password: e.target.value })
                  }
                  placeholder="••••••••"
                  className="w-full pl-10 pr-10 py-2.5 nx-input text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)] p-1"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-11 px-4 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <p className="text-center text-sm text-[var(--nx-text-secondary)] mt-6">
            Don&apos;t have an account?{' '}
            <Link
              href="/register"
              className="font-semibold text-[#A78BFA] hover:underline"
            >
              Create account
            </Link>
          </p>

          <div className="mt-4 pt-4 border-t border-[var(--nx-border)] flex justify-center">
            <InstallButton />
          </div>
        </div>
      </div>
    </div>
  );
}
