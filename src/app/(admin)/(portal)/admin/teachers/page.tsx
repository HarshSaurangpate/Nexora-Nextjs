'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { toast } from 'react-toastify';
import {
  Users,
  UserPlus,
  ShieldCheck,
  Clock,
  Ban,
  CheckCircle2,
  XCircle,
  BookOpen,
  History,
  Search,
  Copy,
} from 'lucide-react';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import {
  AccountStatus,
  AdminTeacherItem,
  TeacherApprovalLogItem,
} from '@/types';
import Loader from '@/components/common/Loader';
import Modal from '@/components/common/Modal';
import EmptyState from '@/components/common/EmptyState';

interface CourseOption {
  id: number;
  course_code: string;
  title: string;
}

interface TeachersListPayload {
  teachers: AdminTeacherItem[];
  available_courses: CourseOption[];
}

function StatusBadge({ status }: { status: AccountStatus }) {
  const map: Record<AccountStatus, { label: string; cls: string }> = {
    ACTIVE: {
      label: 'Active',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    PENDING: {
      label: 'Pending Approval',
      cls: 'bg-amber-50 text-amber-800 border-amber-200',
    },
    SUSPENDED: {
      label: 'Suspended',
      cls: 'bg-rose-50 text-rose-700 border-rose-200',
    },
    REJECTED: {
      label: 'Rejected',
      cls: 'bg-slate-100 text-slate-600 border-slate-300',
    },
  };
  const cfg = map[status] ?? map.ACTIVE;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}

function AdminTeachersContent() {
  const searchParams = useSearchParams();
  const initialStatus =
    (searchParams.get('status') as AccountStatus | 'ALL' | null) || 'ALL';

  const [statusFilter, setStatusFilter] = useState<AccountStatus | 'ALL'>(
    initialStatus
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [teachers, setTeachers] = useState<AdminTeacherItem[]>([]);
  const [availableCourses, setAvailableCourses] = useState<CourseOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    full_name: '',
    email: '',
    password: '',
    mode: 'create' as 'create' | 'invite',
    account_status: 'ACTIVE' as 'ACTIVE' | 'PENDING',
    course_ids: [] as number[],
  });
  const [creating, setCreating] = useState(false);
  const [generatedPassword, setGeneratedPassword] = useState<{
    email: string;
    password: string;
  } | null>(null);

  const [reasonTarget, setReasonTarget] = useState<{
    teacher: AdminTeacherItem;
    action: 'reject' | 'suspend';
  } | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [actingId, setActingId] = useState<number | null>(null);

  const [coursesTarget, setCoursesTarget] = useState<AdminTeacherItem | null>(
    null
  );
  const [selectedCourseIds, setSelectedCourseIds] = useState<number[]>([]);
  const [savingCourses, setSavingCourses] = useState(false);

  const [logsTarget, setLogsTarget] = useState<AdminTeacherItem | null>(null);
  const [logs, setLogs] = useState<TeacherApprovalLogItem[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const reloadTeachers = useCallback(async () => {
    try {
      const res = await apiClient.get<TeachersListPayload>(
        '/admin/teachers?status=ALL'
      );
      if (res.success && res.data) {
        setTeachers(res.data.teachers || []);
        setAvailableCourses(res.data.available_courses || []);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load teachers'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<TeachersListPayload>(
          '/admin/teachers?status=ALL'
        );
        if (!active) return;
        if (res.success && res.data) {
          setTeachers(res.data.teachers || []);
          setAvailableCourses(res.data.available_courses || []);
        }
      } catch (err) {
        if (active) {
          toast.error(extractErrorMessage(err, 'Failed to load teachers'));
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleCreateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const payload = {
        full_name: createForm.full_name.trim(),
        email: createForm.email.trim(),
        password: createForm.password.trim() || undefined,
        mode: createForm.mode,
        account_status: createForm.account_status,
        course_ids: createForm.course_ids,
      };
      const res = await apiClient.post<{
        teacher: AdminTeacherItem;
        temporary_password?: string;
      }>('/admin/teachers', payload);

      toast.success(
        createForm.mode === 'invite'
          ? 'Teacher invitation created'
          : 'Teacher account created'
      );
      if (res.data?.temporary_password) {
        setGeneratedPassword({
          email: res.data.teacher.email,
          password: res.data.temporary_password,
        });
      }
      setCreateOpen(false);
      setCreateForm({
        full_name: '',
        email: '',
        password: '',
        mode: 'create',
        account_status: 'ACTIVE',
        course_ids: [],
      });
      await reloadTeachers();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to create teacher'));
    } finally {
      setCreating(false);
    }
  };

  const handleDirectAction = async (
    teacher: AdminTeacherItem,
    action: 'approve' | 'activate'
  ) => {
    setActingId(teacher.id);
    try {
      await apiClient.post(`/admin/teachers/${teacher.id}/${action}`, {});
      toast.success(
        action === 'approve'
          ? `${teacher.full_name} approved`
          : `${teacher.full_name} activated`
      );
      await reloadTeachers();
    } catch (err) {
      toast.error(extractErrorMessage(err, `Failed to ${action} teacher`));
    } finally {
      setActingId(null);
    }
  };

  const handleReasonSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reasonTarget) return;
    setActingId(reasonTarget.teacher.id);
    try {
      await apiClient.post(
        `/admin/teachers/${reasonTarget.teacher.id}/${reasonTarget.action}`,
        { reason: reasonText.trim() || undefined }
      );
      toast.success(
        reasonTarget.action === 'suspend'
          ? `${reasonTarget.teacher.full_name} suspended & sessions invalidated`
          : `${reasonTarget.teacher.full_name} rejected`
      );
      setReasonTarget(null);
      setReasonText('');
      await reloadTeachers();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Action failed'));
    } finally {
      setActingId(null);
    }
  };

  const handleSaveCourses = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coursesTarget) return;
    setSavingCourses(true);
    try {
      await apiClient.put(`/admin/teachers/${coursesTarget.id}/courses`, {
        course_ids: selectedCourseIds,
      });
      toast.success('Teacher course assignments updated');
      setCoursesTarget(null);
      await reloadTeachers();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update courses'));
    } finally {
      setSavingCourses(false);
    }
  };

  const openLogs = async (teacher: AdminTeacherItem) => {
    setLogsTarget(teacher);
    setLoadingLogs(true);
    try {
      const res = await apiClient.get<TeacherApprovalLogItem[]>(
        `/admin/teachers/${teacher.id}/logs`
      );
      if (res.success) setLogs(res.data || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load logs'));
    } finally {
      setLoadingLogs(false);
    }
  };

  const counts = {
    ALL: teachers.length,
    PENDING: teachers.filter((t) => t.account_status === 'PENDING').length,
    ACTIVE: teachers.filter((t) => t.account_status === 'ACTIVE').length,
    SUSPENDED: teachers.filter((t) => t.account_status === 'SUSPENDED').length,
    REJECTED: teachers.filter((t) => t.account_status === 'REJECTED').length,
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredTeachers = teachers.filter((t) => {
    if (statusFilter !== 'ALL' && t.account_status !== statusFilter) {
      return false;
    }
    if (!q) return true;
    return (
      t.full_name.toLowerCase().includes(q) ||
      t.email.toLowerCase().includes(q) ||
      String(t.id) === q
    );
  });

  if (loading) return <Loader text="Loading teacher accounts..." />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600 mb-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Admin RBAC Control</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            Teacher Account Management
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Provision, invite, approve, suspend, and assign courses to instructors securely.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl shadow-xs shrink-0"
        >
          <UserPlus className="w-4 h-4" /> Create / Invite Teacher
        </button>
      </div>

      {/* One-time generated temporary password notice */}
      {generatedPassword && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm text-emerald-900">
            <strong>Temporary credentials generated for {generatedPassword.email}:</strong>{' '}
            <code className="px-2 py-0.5 rounded bg-white border border-emerald-200 font-mono font-bold">
              {generatedPassword.password}
            </code>
            <p className="text-xs text-emerald-700 mt-0.5">
              Share this password securely; the instructor should update it after signing in.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(generatedPassword.password);
                toast.success('Copied password');
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-emerald-300 rounded-xl text-xs font-semibold text-emerald-800"
            >
              <Copy className="w-3.5 h-3.5" /> Copy
            </button>
            <button
              type="button"
              onClick={() => setGeneratedPassword(null)}
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="flex justify-between items-center">
            <p className="text-xs font-medium text-slate-500 uppercase">Total Teachers</p>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1">{counts.ALL}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="flex justify-between items-center">
            <p className="text-xs font-medium text-slate-500 uppercase">Active</p>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{counts.ACTIVE}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="flex justify-between items-center">
            <p className="text-xs font-medium text-slate-500 uppercase">Pending Approval</p>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-amber-600 mt-1">{counts.PENDING}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="flex justify-between items-center">
            <p className="text-xs font-medium text-slate-500 uppercase">Suspended / Rejected</p>
            <Ban className="w-4 h-4 text-rose-600" />
          </div>
          <p className="text-2xl font-bold text-rose-600 mt-1">
            {counts.SUSPENDED + counts.REJECTED}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(['ALL', 'PENDING', 'ACTIVE', 'SUSPENDED', 'REJECTED'] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  statusFilter === st
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st} ({counts[st]})
              </button>
            )
          )}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search teacher name, email, or ID..."
            className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>

      {/* Teachers Table */}
      {filteredTeachers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No Teacher Accounts Found"
          description="No teacher accounts match the selected status filter."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          <div className="md:hidden divide-y divide-slate-100">
            {filteredTeachers.map((t) => (
              <div key={t.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-slate-900">
                      {t.full_name}{' '}
                      <span className="font-mono text-xs text-slate-400">
                        #{t.id}
                      </span>
                    </p>
                    <p className="text-xs text-slate-500 break-all">{t.email}</p>
                  </div>
                  <StatusBadge status={t.account_status} />
                </div>

                {t.status_reason && (
                  <p className="text-xs text-slate-500 bg-slate-50 rounded-lg px-2.5 py-1.5">
                    {t.status_reason}
                  </p>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {t.assigned_courses.length === 0 ? (
                    <span className="text-xs text-slate-400">
                      No courses assigned
                    </span>
                  ) : (
                    t.assigned_courses.map((c) => (
                      <span
                        key={c.course_id}
                        className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold"
                      >
                        {c.course_code}
                      </span>
                    ))
                  )}
                </div>

                <div className="text-xs text-slate-500">
                  Created {new Date(t.created_at).toLocaleDateString()}
                  {t.created_by_name ? ` by ${t.created_by_name}` : ''}
                  {t.approved_by_name ? ` • Approved by ${t.approved_by_name}` : ''}
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {t.account_status === 'PENDING' && (
                    <>
                      <button
                        type="button"
                        disabled={actingId === t.id}
                        onClick={() => handleDirectAction(t, 'approve')}
                        className="min-h-10 inline-flex items-center gap-1 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        disabled={actingId === t.id}
                        onClick={() => {
                          setReasonTarget({ teacher: t, action: 'reject' });
                          setReasonText('');
                        }}
                        className="min-h-10 inline-flex items-center gap-1 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-xl"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </>
                  )}
                  {t.account_status === 'ACTIVE' && (
                    <button
                      type="button"
                      disabled={actingId === t.id}
                      onClick={() => {
                        setReasonTarget({ teacher: t, action: 'suspend' });
                        setReasonText('');
                      }}
                      className="min-h-10 inline-flex items-center gap-1 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-xl"
                    >
                      <Ban className="w-3.5 h-3.5" /> Suspend
                    </button>
                  )}
                  {(t.account_status === 'SUSPENDED' ||
                    t.account_status === 'REJECTED') && (
                    <button
                      type="button"
                      disabled={actingId === t.id}
                      onClick={() => handleDirectAction(t, 'activate')}
                      className="min-h-10 inline-flex items-center gap-1 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold rounded-xl"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Activate
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setCoursesTarget(t);
                      setSelectedCourseIds(
                        t.assigned_courses.map((c) => c.course_id)
                      );
                    }}
                    className="min-h-10 inline-flex items-center gap-1 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl"
                  >
                    <BookOpen className="w-3.5 h-3.5" /> Courses
                  </button>
                  <button
                    type="button"
                    onClick={() => openLogs(t)}
                    className="min-h-10 inline-flex items-center gap-1 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl"
                  >
                    <History className="w-3.5 h-3.5" /> Logs
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                  <th className="py-3.5 px-4">Instructor</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Assigned Courses</th>
                  <th className="py-3.5 px-4">Approval / Audit</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredTeachers.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-slate-900">
                        {t.full_name}{' '}
                        <span className="font-mono text-xs text-slate-400">
                          #{t.id}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">{t.email}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={t.account_status} />
                      {t.status_reason && (
                        <p className="text-[11px] text-slate-500 mt-1 max-w-xs">
                          {t.status_reason}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1">
                        {t.assigned_courses.length === 0 ? (
                          <span className="text-xs text-slate-400">
                            No courses assigned
                          </span>
                        ) : (
                          t.assigned_courses.map((c) => (
                            <span
                              key={c.course_id}
                              className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold"
                            >
                              {c.course_code}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500">
                      <div>
                        Created {new Date(t.created_at).toLocaleDateString()}
                        {t.created_by_name ? ` by ${t.created_by_name}` : ''}
                      </div>
                      {t.approved_by_name && (
                        <div className="text-emerald-700">
                          Approved by {t.approved_by_name}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {t.account_status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              disabled={actingId === t.id}
                              onClick={() => handleDirectAction(t, 'approve')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                            </button>
                            <button
                              type="button"
                              disabled={actingId === t.id}
                              onClick={() => {
                                setReasonTarget({ teacher: t, action: 'reject' });
                                setReasonText('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-xl"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Reject
                            </button>
                          </>
                        )}

                        {t.account_status === 'ACTIVE' && (
                          <button
                            type="button"
                            disabled={actingId === t.id}
                            onClick={() => {
                              setReasonTarget({ teacher: t, action: 'suspend' });
                              setReasonText('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-xl"
                          >
                            <Ban className="w-3.5 h-3.5" /> Suspend
                          </button>
                        )}

                        {(t.account_status === 'SUSPENDED' ||
                          t.account_status === 'REJECTED') && (
                          <button
                            type="button"
                            disabled={actingId === t.id}
                            onClick={() => handleDirectAction(t, 'activate')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold rounded-xl"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Activate
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setCoursesTarget(t);
                            setSelectedCourseIds(
                              t.assigned_courses.map((c) => c.course_id)
                            );
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl"
                        >
                          <BookOpen className="w-3.5 h-3.5" /> Courses
                        </button>

                        <button
                          type="button"
                          onClick={() => openLogs(t)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl"
                        >
                          <History className="w-3.5 h-3.5" /> Logs
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Invite Teacher Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create or Invite Teacher"
      >
        <form onSubmit={handleCreateTeacher} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['create', 'Create Account'],
                ['invite', 'Invite Instructor'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() =>
                  setCreateForm((prev) => ({
                    ...prev,
                    mode: m,
                    account_status: m === 'invite' ? 'PENDING' : 'ACTIVE',
                  }))
                }
                className={`py-2 px-3 rounded-xl border text-xs font-semibold ${
                  createForm.mode === m
                    ? 'bg-indigo-50 border-indigo-600 text-indigo-700'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={createForm.full_name}
              onChange={(e) =>
                setCreateForm({ ...createForm, full_name: e.target.value })
              }
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Email Address *
            </label>
            <input
              type="email"
              required
              value={createForm.email}
              onChange={(e) =>
                setCreateForm({ ...createForm, email: e.target.value })
              }
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Password (optional — leave blank to auto-generate securely)
            </label>
            <input
              type="password"
              value={createForm.password}
              onChange={(e) =>
                setCreateForm({ ...createForm, password: e.target.value })
              }
              placeholder="Min 8 chars, uppercase, number, special char"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Initial Account Status
            </label>
            <select
              value={createForm.account_status}
              onChange={(e) =>
                setCreateForm({
                  ...createForm,
                  account_status: e.target.value as 'ACTIVE' | 'PENDING',
                })
              }
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            >
              <option value="ACTIVE">ACTIVE (Can log into Teacher Portal immediately)</option>
              <option value="PENDING">PENDING (Requires Admin approval before login)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Assign Official Courses
            </label>
            <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-xl p-2.5 space-y-1.5">
              {availableCourses.map((c) => {
                const checked = createForm.course_ids.includes(c.id);
                return (
                  <label
                    key={c.id}
                    className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setCreateForm((prev) => ({
                          ...prev,
                          course_ids: checked
                            ? prev.course_ids.filter((id) => id !== c.id)
                            : [...prev.course_ids, c.id],
                        }))
                      }
                      className="checkbox checkbox-xs checkbox-primary"
                    />
                    <span className="font-semibold">{c.course_code}</span> —{' '}
                    <span className="truncate">{c.title}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 bg-slate-100 rounded-xl text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold disabled:opacity-60"
            >
              {creating ? 'Provisioning...' : 'Create Teacher'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reject / Suspend Reason Modal */}
      <Modal
        isOpen={Boolean(reasonTarget)}
        onClose={() => setReasonTarget(null)}
        title={
          reasonTarget?.action === 'suspend'
            ? `Suspend ${reasonTarget.teacher.full_name}`
            : `Reject ${reasonTarget?.teacher.full_name || ''}`
        }
      >
        <form onSubmit={handleReasonSubmit} className="space-y-4">
          <p className="text-xs text-slate-600">
            {reasonTarget?.action === 'suspend'
              ? 'Suspending revokes all active sessions immediately and prevents login until reactivated.'
              : 'Rejecting marks the instructor application as rejected and blocks login.'}
          </p>
          <textarea
            rows={3}
            value={reasonText}
            onChange={(e) => setReasonText(e.target.value)}
            placeholder="Reason (optional but recommended for audit history)..."
            className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReasonTarget(null)}
              className="px-4 py-2 bg-slate-100 rounded-xl text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={actingId !== null}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-sm font-semibold"
            >
              Confirm {reasonTarget?.action === 'suspend' ? 'Suspend' : 'Reject'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Assign Courses Modal */}
      <Modal
        isOpen={Boolean(coursesTarget)}
        onClose={() => setCoursesTarget(null)}
        title={`Assign Courses — ${coursesTarget?.full_name || ''}`}
      >
        <form onSubmit={handleSaveCourses} className="space-y-4">
          <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-xl p-3 space-y-2">
            {availableCourses.map((c) => {
              const checked = selectedCourseIds.includes(c.id);
              return (
                <label
                  key={c.id}
                  className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setSelectedCourseIds((prev) =>
                        checked
                          ? prev.filter((id) => id !== c.id)
                          : [...prev, c.id]
                      )
                    }
                    className="checkbox checkbox-xs checkbox-primary"
                  />
                  <strong>{c.course_code}</strong> — {c.title}
                </label>
              );
            })}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCoursesTarget(null)}
              className="px-4 py-2 bg-slate-100 rounded-xl text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingCourses}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold"
            >
              {savingCourses ? 'Saving...' : 'Save Courses'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Approval Audit Logs Modal */}
      <Modal
        isOpen={Boolean(logsTarget)}
        onClose={() => setLogsTarget(null)}
        title={`Audit Trail — ${logsTarget?.full_name || ''}`}
      >
        {loadingLogs ? (
          <Loader text="Loading audit logs..." />
        ) : logs.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            No audit events recorded yet.
          </p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {logs.map((l) => (
              <div
                key={l.id}
                className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1"
              >
                <div className="flex justify-between font-bold text-slate-800">
                  <span>{l.action}</span>
                  <span className="text-slate-400 font-normal">
                    {new Date(l.created_at).toLocaleString()}
                  </span>
                </div>
                {l.reason && <p className="text-slate-600">{l.reason}</p>}
                {l.actor_name && (
                  <p className="text-[11px] text-slate-400">
                    By {l.actor_name}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function AdminTeachersPage() {
  return (
    <Suspense fallback={<Loader text="Loading admin portal..." />}>
      <AdminTeachersContent />
    </Suspense>
  );
}
