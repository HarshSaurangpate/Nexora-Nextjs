'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, LogOut, Menu, User, CheckCheck, Sun, Moon } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useNexoraTheme } from '@/contexts/ThemeContext';
import { apiClient } from '@/lib/api/client';
import { NotificationItem } from '@/types';
import InstallButton from '@/components/pwa/InstallButton';
import NexoraLogo from './NexoraLogo';

export default function Navbar({ onMenuClick }: { onMenuClick: () => void }) {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useNexoraTheme();
  const router = useRouter();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const loadNotifications = async () => {
      try {
        const res = await apiClient.get<{
          notifications: NotificationItem[];
          unread_count: number;
        }>('/notifications');
        if (active && res.success && res.data) {
          setNotifications(res.data.notifications || []);
          setUnreadCount(res.data.unread_count || 0);
        }
      } catch {
        // ignore silent polling failure
      }
    };
    loadNotifications();
    const timer = setInterval(loadNotifications, 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMarkRead = async (id: number) => {
    try {
      await apiClient.patch(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiClient.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  const profilePath =
    user?.role === 'admin'
      ? '/admin/teachers'
      : user?.role === 'teacher'
        ? '/teacher/profile'
        : '/student/profile';
  const initials = (user?.full_name || 'U')
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-20 min-h-16 pt-safe bg-[var(--nx-bg-secondary)]/95 backdrop-blur-md border-b border-[var(--nx-border)] px-3 sm:px-6 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onMenuClick}
          className="lg:hidden min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-[var(--nx-text-secondary)] hover:bg-[var(--nx-elevated)] hover:text-[var(--nx-text-primary)] shrink-0"
          aria-label="Toggle menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="sm:hidden min-w-0">
          <NexoraLogo size="sm" />
        </div>
        <div className="hidden sm:block min-w-0">
          <p className="text-sm font-medium text-[var(--nx-text-secondary)] truncate">
            Welcome back,{' '}
            <span className="text-[var(--nx-text-primary)] font-semibold">
              {user?.full_name}
            </span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
        <InstallButton compact />

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-[var(--nx-text-secondary)] hover:text-[var(--nx-accent-text)] hover:bg-[var(--nx-elevated)] transition-colors"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* Notifications Dropdown */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => {
              setNotifOpen((o) => !o);
              setProfileOpen(false);
            }}
            className="relative min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-[var(--nx-text-secondary)] hover:bg-[var(--nx-elevated)] hover:text-[var(--nx-text-primary)] transition-colors"
            aria-label="Notifications"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#506375] text-white text-[10px] font-bold flex items-center justify-center">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="fixed inset-x-3 top-16 sm:inset-x-auto sm:top-full sm:absolute sm:right-0 sm:mt-2 sm:w-96 bg-[var(--nx-card)] rounded-2xl shadow-2xl border border-[var(--nx-border)] overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-[var(--nx-border)] flex items-center justify-between">
                <span className="text-sm font-semibold text-[var(--nx-text-primary)]">
                  Notifications
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-xs font-medium text-[var(--nx-accent-text)] hover:underline flex items-center gap-1"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-[var(--nx-border)]">
                {notifications.length === 0 ? (
                  <div className="py-8 text-center text-sm text-[var(--nx-text-secondary)]">
                    No notifications yet
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => !n.is_read && handleMarkRead(n.id)}
                      className={`px-4 py-3 cursor-pointer transition-colors ${
                        n.is_read
                          ? 'bg-[var(--nx-card)] hover:bg-[var(--nx-elevated)]/60'
                          : 'bg-[var(--nx-accent-soft)] hover:bg-[var(--nx-accent-soft-hover)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-[var(--nx-text-primary)]">
                          {n.title}
                        </p>
                        {!n.is_read && (
                          <span className="w-2 h-2 rounded-full bg-[var(--nx-accent-text)] mt-1.5 shrink-0" />
                        )}
                      </div>
                      {n.message && (
                        <p className="text-xs text-[var(--nx-text-secondary)] mt-0.5 line-clamp-2">
                          {n.message}
                        </p>
                      )}
                      <p className="text-[11px] text-[var(--nx-text-secondary)]/75 mt-1">
                        {new Date(n.created_at).toLocaleString()}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Profile Dropdown */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => {
              setProfileOpen((o) => !o);
              setNotifOpen(false);
            }}
            className="flex items-center gap-2 sm:gap-2.5 pl-1.5 pr-2 sm:pr-3 min-h-11 rounded-xl hover:bg-[var(--nx-elevated)] transition-colors"
            aria-label="User menu"
          >
            <div className="w-8 h-8 rounded-lg bg-[#506375] text-white text-xs font-semibold flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="hidden md:block text-left">
              <p className="text-sm font-medium text-[var(--nx-text-primary)] leading-tight">
                {user?.full_name}
              </p>
              <p className="text-[11px] text-[var(--nx-text-secondary)] capitalize">
                {user?.role}
              </p>
            </div>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-56 max-w-[calc(100vw-1.5rem)] bg-[var(--nx-card)] rounded-2xl shadow-2xl border border-[var(--nx-border)] py-1.5 z-50">
              <div className="px-4 py-2 border-b border-[var(--nx-border)]">
                <p className="text-sm font-semibold text-[var(--nx-text-primary)] truncate">
                  {user?.full_name}
                </p>
                <p className="text-xs text-[var(--nx-text-secondary)] truncate">
                  {user?.email}
                </p>
              </div>
              {user?.role !== 'admin' && (
                <Link
                  href={profilePath}
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2.5 px-4 min-h-11 text-sm text-[var(--nx-text-primary)] hover:bg-[var(--nx-elevated)]"
                >
                  <User className="w-4 h-4 text-[var(--nx-text-secondary)]" />
                  My Profile
                </Link>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2.5 px-4 min-h-11 text-sm text-[#F43F5E] hover:bg-rose-500/10"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
