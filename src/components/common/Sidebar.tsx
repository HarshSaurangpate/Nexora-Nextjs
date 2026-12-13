'use client';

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
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed top-0 left-0 z-40 h-screen w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-slate-900 text-base tracking-tight block leading-none">
                EduSphere <span className="text-indigo-600">AI</span>
              </span>
              <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">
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
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {links.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.to || pathname.startsWith(`${item.to}/`);
            return (
              <Link
                key={item.to}
                href={item.to}
                onClick={onClose}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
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
