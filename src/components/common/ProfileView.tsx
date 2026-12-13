'use client';

import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { User as UserIcon, Mail, Shield, Lock, Save, KeyRound } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import { validatePasswordStrength } from '@/lib/auth/password';
import { User } from '@/types';
import PasswordRequirements from '@/components/common/PasswordRequirements';
import InstallButton from '@/components/pwa/InstallButton';

export default function ProfileView() {
  const { user, updateUser } = useAuth();
  const [profileForm, setProfileForm] = useState({
    full_name: user?.full_name || '',
    email: user?.email || '',
  });
  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
    otp: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiClient.put<User>('/auth/me', profileForm);
      if (res.success && res.data) {
        updateUser(res.data);
        toast.success('Profile updated successfully');
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update profile'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSendPasswordOtp = async () => {
    setSendingOtp(true);
    try {
      const res = await apiClient.post('/auth/password/send-otp');
      toast.success(
        res.message || `Verification code sent to ${user?.email}`
      );
      setOtpSent(true);
      setCooldown(60);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to send verification code'));
    } finally {
      setSendingOtp(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    const pwdCheck = validatePasswordStrength(passwordForm.new_password);
    if (!pwdCheck.valid) {
      toast.error(pwdCheck.message);
      return;
    }
    if (passwordForm.new_password !== passwordForm.confirm_password) {
      toast.error('New passwords do not match');
      return;
    }
    if (!/^\d{6}$/.test(passwordForm.otp.trim())) {
      toast.error('Please enter the 6-digit email verification code');
      return;
    }

    setSavingPassword(true);
    try {
      await apiClient.put('/auth/password', {
        current_password: passwordForm.current_password,
        new_password: passwordForm.new_password,
        otp: passwordForm.otp.trim(),
      });
      toast.success('Password updated successfully');
      setPasswordForm({
        current_password: '',
        new_password: '',
        confirm_password: '',
        otp: '',
      });
      setOtpSent(false);
      setCooldown(0);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to change password'));
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">
            Account Settings
          </h1>
          <p className="text-sm text-[var(--nx-text-secondary)] mt-1">
            Manage your profile information and security credentials
          </p>
        </div>
        <InstallButton />
      </div>

      <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5 sm:p-6 flex items-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-[#8B5CF6] text-white text-xl font-bold flex items-center justify-center shrink-0">
          {(user?.full_name || 'U').charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-[var(--nx-text-primary)] truncate">
            {user?.full_name}
          </h2>
          <p className="text-sm text-[var(--nx-text-secondary)] truncate">
            {user?.email}
          </p>
          <span className="inline-flex items-center gap-1 mt-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30 capitalize">
            <Shield className="w-3 h-3" />
            {user?.role}
          </span>
        </div>
      </div>

      <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5 sm:p-6">
        <h3 className="text-base font-semibold text-[var(--nx-text-primary)] mb-4">
          Personal Information
        </h3>
        <form onSubmit={handleProfileUpdate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1.5">
              Full Name
            </label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={profileForm.full_name}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, full_name: e.target.value })
                }
                className="w-full pl-10 pr-4 py-2.5 nx-input text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={profileForm.email}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, email: e.target.value })
                }
                className="w-full pl-10 pr-4 py-2.5 nx-input text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="px-4 min-h-11 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl flex items-center gap-2 transition-colors disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {savingProfile ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>

      <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5 sm:p-6">
        <div className="mb-4">
          <h3 className="text-base font-semibold text-[var(--nx-text-primary)]">
            Change Password
          </h3>
          <p className="text-xs text-[var(--nx-text-secondary)] mt-0.5">
            Email verification is required to update your password. A 6-digit
            OTP will be sent to <strong className="text-[var(--nx-text-primary)]">{user?.email}</strong>.
          </p>
        </div>

        <form onSubmit={handlePasswordChange} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1.5">
              Current Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={passwordForm.current_password}
                onChange={(e) =>
                  setPasswordForm({
                    ...passwordForm,
                    current_password: e.target.value,
                  })
                }
                className="w-full pl-10 pr-4 py-2.5 nx-input text-sm"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1.5">
                New Password
              </label>
              <input
                type="password"
                required
                value={passwordForm.new_password}
                onChange={(e) =>
                  setPasswordForm({
                    ...passwordForm,
                    new_password: e.target.value,
                  })
                }
                className="w-full px-3.5 py-2.5 nx-input text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1.5">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                value={passwordForm.confirm_password}
                onChange={(e) =>
                  setPasswordForm({
                    ...passwordForm,
                    confirm_password: e.target.value,
                  })
                }
                className="w-full px-3.5 py-2.5 nx-input text-sm"
              />
            </div>
          </div>
          <PasswordRequirements password={passwordForm.new_password} />

          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1.5">
              Email Verification Code (OTP)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1 min-w-0">
                <KeyRound className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={passwordForm.otp}
                  onChange={(e) =>
                    setPasswordForm({
                      ...passwordForm,
                      otp: e.target.value.replace(/\D/g, ''),
                    })
                  }
                  placeholder="Enter 6-digit OTP"
                  className="w-full pl-10 pr-4 py-2.5 nx-input text-sm tracking-widest font-semibold"
                />
              </div>
              <button
                type="button"
                onClick={handleSendPasswordOtp}
                disabled={sendingOtp || cooldown > 0}
                className="px-4 min-h-11 rounded-xl bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 text-[#A78BFA] border border-[#8B5CF6]/30 text-xs font-semibold whitespace-nowrap disabled:opacity-50 transition-colors shrink-0"
              >
                {sendingOtp
                  ? 'Sending OTP...'
                  : cooldown > 0
                    ? `Resend OTP (${cooldown}s)`
                    : otpSent
                      ? 'Resend OTP'
                      : 'Send OTP to Email'}
              </button>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingPassword}
              className="px-4 min-h-11 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-60"
            >
              {savingPassword ? 'Updating...' : 'Verify & Update Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
