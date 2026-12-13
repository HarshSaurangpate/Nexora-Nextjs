'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  BookOpen,
  FileText,
  HelpCircle,
  ClipboardList,
  CalendarCheck,
  FolderOpen,
  CheckSquare,
  Bot,
  GraduationCap,
  X,
  ArrowLeftRight,
  Layers,
  MessageCircle,
  Users,
  ShieldCheck,
} from 'lucide-react';
import { UserRole } from '@/types';

const TEACHER_LINKS = [
  { to: '/teacher/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/teacher/courses', label: 'Courses', icon: BookOpen },
  { to: '/teacher/students', label: 'Student Management', icon: Users },
  { to: '/teacher/select-course', label: 'Switch Course', icon: ArrowLeftRight },
  { to: '/teacher/chat', label: 'Chat', icon: MessageCircle },
  { to: '/teacher/assignments', label: 'Assignments', icon: FileText },
  { to: '/teacher/submissions', label: 'Submissions', icon: CheckSquare },
  { to: '/teacher/quizzes', label: 'Quizzes', icon: ClipboardList },
  { to: '/teacher/questions', label: 'Question Bank', icon: HelpCircle },
  { to: '/teacher/attendance', label: 'Attendance', icon: CalendarCheck },
  { to: '/teacher/materials', label: 'Study Materials', icon: FolderOpen },
];

const STUDENT_LINKS = [
  { to: '/student/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/student/modules', label: 'Modules', icon: Layers },
  { to: '/student/question-bank', label: 'Question Bank', icon: HelpCircle },
  { to: '/student/chat', label: 'Chat', icon: MessageCircle },
  { to: '/student/select-course', label: 'Switch Course', icon: ArrowLeftRight },
  { to: '/student/courses', label: 'Courses', icon: BookOpen },
  { to: '/student/assignments', label: 'Assignments', icon: FileText },
  { to: '/student/submissions', label: 'Submissions', icon: CheckSquare },
  { to: '/student/quizzes', label: 'Quizzes', icon: ClipboardList },
  { to: '/student/attendance', label: 'Attendance', icon: CalendarCheck },
  { to: '/student/ai-chat', label: 'EduSphere AI', icon: Bot },
];

const ADMIN_LINKS = [
  { to: '/admin/teachers', label: 'Teacher Management', icon: Users },
  { to: '/admin/teachers?status=PENDING', label: 'Pending Approvals', icon: ShieldCheck },
];

export default function Sidebar({
  role = 'student',
  isOpen,
  onClose,
}: {
  role?: UserRole;
  isOpen: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const syncSearch = () => {
      setSearchQuery(typeof window !== 'undefined' ? window.location.search : '');
    };
    syncSearch();
    window.addEventListener('popstate', syncSearch);
    return () => window.removeEventListener('popstate', syncSearch);
  }, [pathname]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const links =
    role === 'admin'
      ? ADMIN_LINKS
      : role === 'teacher'
        ? TEACHER_LINKS
        : STUDENT_LINKS;

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Portal navigation"
        className={`fixed top-0 left-0 z-40 h-dvh w-64 max-w-[82vw] pt-safe pb-safe bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-4 sm:px-5 flex items-center justify-between border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="font-bold text-slate-900 text-base tracking-tight block leading-none truncate">
                EduSphere <span className="text-indigo-600">AI</span>
              </span>
              <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider truncate block">
                {role === 'admin'
                  ? 'Admin Portal'
                  : role === 'teacher'
                    ? 'Instructor Portal'
                    : 'Student Portal'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="lg:hidden min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 shrink-0"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto overscroll-contain">
          {links.map((item) => {
            const Icon = item.icon;
            const [itemPath, itemQuery] = item.to.split('?');
            const hasPendingFilter = searchQuery.includes('status=PENDING');
            const isActive = itemQuery
              ? pathname === itemPath && hasPendingFilter
              : pathname === itemPath
                ? role === 'admin'
                  ? !hasPendingFilter
                  : true
                : pathname.startsWith(`${itemPath}/`);

            return (
              <Link
                key={item.to}
                href={item.to}
                onClick={() => {
                  setSearchQuery(itemQuery ? `?${itemQuery}` : '');
                  onClose();
                }}
                className={`flex items-center gap-3 px-3.5 min-h-11 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100">
          <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
            <p className="text-xs font-semibold text-slate-700">
              EduSphere LMS v2.0
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              AI-Powered Learning Platform
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
