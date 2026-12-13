'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { toast } from 'react-toastify';
import {
  Plus,
  FileText,
  Calendar,
  Edit2,
  Trash2,
  Paperclip,
  Users,
  BookOpen,
  ArrowLeft,
  Search,
  Send,
  Lock,
  Archive,
  Eye,
  Clock,
  CheckCircle2,
  Upload,
  Download,
  X,
} from 'lucide-react';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import { useAuth } from '@/contexts/AuthContext';
import {
  Assignment,
  Course,
  SubjectAssignmentSummary,
} from '@/types';
import Loader from '@/components/common/Loader';
import Modal from '@/components/common/Modal';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import EmptyState from '@/components/common/EmptyState';
import {
  AssignmentStatusBadge,
  formatFileSize,
  toProtectedDownloadUrl,
} from '@/components/assignments/AssignmentBadges';

const FILE_TYPE_CHOICES = [
  'pdf',
  'doc',
  'docx',
  'ppt',
  'pptx',
  'zip',
  'txt',
  'java',
  'py',
  'c',
  'cpp',
  'sql',
  'png',
  'jpg',
];

const DEFAULT_ALLOWED_TYPES = ['pdf', 'doc', 'docx', 'zip', 'java', 'py', 'c', 'cpp', 'sql', 'txt'];

interface AssignmentFormState {
  module_id: string;
  title: string;
  description: string;
  instructions: string;
  due_date: string;
  max_marks: number;
  max_file_size_mb: number;
  allowed_file_types: string[];
  allow_late_submission: boolean;
  allow_resubmission: boolean;
  status: 'draft' | 'published' | 'closed';
  files: File[];
  remove_attachment_ids: number[];
}

const initialForm: AssignmentFormState = {
  module_id: '',
  title: '',
  description: '',
  instructions: '',
  due_date: '',
  max_marks: 100,
  max_file_size_mb: 10,
  allowed_file_types: DEFAULT_ALLOWED_TYPES,
  allow_late_submission: false,
  allow_resubmission: true,
  status: 'published',
  files: [],
  remove_attachment_ids: [],
};

function toDateTimeLocal(value?: string | null): string {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function TeacherAssignmentsPage() {
  const { selectedCourse } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [activeCourseId, setActiveCourseId] = useState<string>(
    selectedCourse?.id ? String(selectedCourse.id) : ''
  );

  const [subjects, setSubjects] = useState<SubjectAssignmentSummary[]>([]);
  const [selectedSubject, setSelectedSubject] =
    useState<SubjectAssignmentSummary | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);

  const [loadingCourses, setLoadingCourses] = useState(true);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [loadingAssignments, setLoadingAssignments] = useState(false);

  const [subjectSearch, setSubjectSearch] = useState('');
  const [assignmentSearch, setAssignmentSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showArchived, setShowArchived] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Assignment | null>(null);
  const [form, setForm] = useState<AssignmentFormState>(initialForm);
  const [saving, setSaving] = useState(false);

  const [viewTarget, setViewTarget] = useState<Assignment | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    assignment: Assignment;
    mode: 'delete' | 'archive';
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<Course[]>('/courses');
        if (!active) return;
        const list = res.data || [];
        setCourses(list);
        if (!activeCourseId && list.length > 0) {
          setActiveCourseId(
            selectedCourse?.id ? String(selectedCourse.id) : String(list[0].id)
          );
        }
      } catch (err) {
        if (active) {
          toast.error(extractErrorMessage(err, 'Failed to load courses'));
        }
      } finally {
        if (active) setLoadingCourses(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedCourse?.id, activeCourseId]);

  const loadSubjects = useCallback(async (courseId: string) => {
    if (!courseId) return;
    setLoadingSubjects(true);
    try {
      const res = await apiClient.get<{
        course: Course;
        subjects: SubjectAssignmentSummary[];
      }>(`/courses/${courseId}/subjects`);
      if (res.success && res.data) {
        setSubjects(res.data.subjects || []);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load course subjects'));
    } finally {
      setLoadingSubjects(false);
    }
  }, []);

  useEffect(() => {
    if (!activeCourseId) return;
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<{
          course: Course;
          subjects: SubjectAssignmentSummary[];
        }>(`/courses/${activeCourseId}/subjects`);
        if (active && res.success && res.data) {
          setSubjects(res.data.subjects || []);
        }
      } catch (err) {
        if (active) {
          toast.error(extractErrorMessage(err, 'Failed to load course subjects'));
        }
      } finally {
        if (active) setLoadingSubjects(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeCourseId]);

  const loadSubjectAssignments = useCallback(
    async (subjectId: number, includeArchived = showArchived) => {
      setLoadingAssignments(true);
      try {
        const res = await apiClient.get<{
          subject: SubjectAssignmentSummary;
          assignments: Assignment[];
        }>(
          `/teacher/subjects/${subjectId}/assignments?includeArchived=${includeArchived ? '1' : '0'}`
        );
        if (res.success && res.data) {
          setAssignments(res.data.assignments || []);
        }
      } catch (err) {
        toast.error(
          extractErrorMessage(err, 'Failed to load subject assignments')
        );
      } finally {
        setLoadingAssignments(false);
      }
    },
    [showArchived]
  );

  const openSubject = (subject: SubjectAssignmentSummary) => {
    setSelectedSubject(subject);
    setAssignmentSearch('');
    setStatusFilter('all');
    loadSubjectAssignments(subject.id, showArchived);
  };

  const openCreate = () => {
    if (!selectedSubject) return;
    setEditing(null);
    setForm({
      ...initialForm,
      module_id: String(selectedSubject.id),
      allowed_file_types: DEFAULT_ALLOWED_TYPES,
    });
    setModalOpen(true);
  };

  const openEdit = (item: Assignment) => {
    setEditing(item);
    setForm({
      module_id: item.module_id ? String(item.module_id) : String(selectedSubject?.id || ''),
      title: item.title,
      description: item.description || '',
      instructions: item.instructions || '',
      due_date: toDateTimeLocal(item.due_date),
      max_marks: item.max_marks || 100,
      max_file_size_mb: item.max_file_size_mb || 10,
      allowed_file_types:
        item.allowed_file_types && item.allowed_file_types.length > 0
          ? item.allowed_file_types
          : DEFAULT_ALLOWED_TYPES,
      allow_late_submission: Boolean(item.allow_late_submission),
      allow_resubmission:
        item.allow_resubmission !== undefined
          ? Boolean(item.allow_resubmission)
          : true,
      status:
        item.status === 'draft' || item.status === 'closed'
          ? item.status
          : 'published',
      files: [],
      remove_attachment_ids: [],
    });
    setModalOpen(true);
  };

  const toggleAllowedType = (ext: string) => {
    setForm((prev) => {
      const exists = prev.allowed_file_types.includes(ext);
      const next = exists
        ? prev.allowed_file_types.filter((e) => e !== ext)
        : [...prev.allowed_file_types, ext];
      return { ...prev, allowed_file_types: next };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error('Please enter an assignment title');
      return;
    }
    if (form.allowed_file_types.length === 0) {
      toast.error('Select at least one allowed submission file format');
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('title', form.title.trim());
      fd.append('description', form.description.trim());
      fd.append('instructions', form.instructions.trim());
      fd.append(
        'due_date',
        form.due_date ? new Date(form.due_date).toISOString() : ''
      );
      fd.append('max_marks', String(form.max_marks));
      fd.append('max_file_size_mb', String(form.max_file_size_mb));
      fd.append(
        'allowed_file_types',
        JSON.stringify(form.allowed_file_types)
      );
      fd.append('allow_late_submission', String(form.allow_late_submission));
      fd.append('allow_resubmission', String(form.allow_resubmission));
      fd.append('status', form.status);
      if (form.module_id) {
        fd.append('module_id', form.module_id);
      }

      for (const file of form.files) {
        fd.append('files', file);
      }

      if (editing) {
        if (form.remove_attachment_ids.length > 0) {
          fd.append(
            'remove_attachment_ids',
            JSON.stringify(form.remove_attachment_ids)
          );
        }
        await apiClient.patch(`/teacher/assignments/${editing.id}`, fd);
        toast.success('Assignment updated successfully');
      } else if (selectedSubject) {
        await apiClient.post(
          `/teacher/subjects/${selectedSubject.id}/assignments`,
          fd
        );
        toast.success(
          form.status === 'draft'
            ? 'Assignment saved as draft'
            : 'Assignment published to students'
        );
      }

      setModalOpen(false);
      if (selectedSubject) {
        await loadSubjectAssignments(selectedSubject.id, showArchived);
      }
      if (activeCourseId) {
        await loadSubjects(activeCourseId);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save assignment'));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusAction = async (
    assignment: Assignment,
    action: 'publish' | 'close' | 'archive'
  ) => {
    try {
      await apiClient.post(
        `/teacher/assignments/${assignment.id}/${action}`,
        {}
      );
      toast.success(
        action === 'publish'
          ? 'Assignment published to enrolled students'
          : action === 'close'
            ? 'Assignment closed'
            : 'Assignment archived'
      );
      if (selectedSubject) {
        await loadSubjectAssignments(selectedSubject.id, showArchived);
      }
      if (activeCourseId) {
        await loadSubjects(activeCourseId);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, `Failed to ${action} assignment`));
    }
  };

  const handleConfirmDeleteOrArchive = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.mode === 'archive') {
        await apiClient.post(
          `/teacher/assignments/${deleteTarget.assignment.id}/archive`,
          {}
        );
        toast.success('Assignment archived cleanly');
      } else {
        await apiClient.delete(
          `/teacher/assignments/${deleteTarget.assignment.id}`
        );
        toast.success('Assignment deleted');
      }
      setDeleteTarget(null);
      if (selectedSubject) {
        await loadSubjectAssignments(selectedSubject.id, showArchived);
      }
      if (activeCourseId) {
        await loadSubjects(activeCourseId);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Action failed'));
    } finally {
      setDeleting(false);
    }
  };

  const activeCourse =
    courses.find((c) => String(c.id) === activeCourseId) || selectedCourse;

  const filteredSubjects = subjects.filter((s) => {
    const q = subjectSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      s.title.toLowerCase().includes(q) ||
      `module ${s.module_number}`.includes(q) ||
      s.syllabus_content.toLowerCase().includes(q)
    );
  });

  const filteredAssignments = assignments.filter((a) => {
    if (statusFilter !== 'all' && (a.status || 'published') !== statusFilter) {
      return false;
    }
    const q = assignmentSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      a.title.toLowerCase().includes(q) ||
      (a.description || '').toLowerCase().includes(q)
    );
  });

  if (loadingCourses) return <Loader text="Loading your courses..." />;

  const totalSubjectAssignments = subjects.reduce(
    (sum, s) => sum + s.total_assignments,
    0
  );
  const totalSubjectPending = subjects.reduce(
    (sum, s) => sum + s.pending_evaluations,
    0
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#22D3EE] mb-1">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Subject-wise Assignment Management</span>
            {activeCourse?.course_code && (
              <span className="px-2 py-0.5 rounded-full bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30">
                {activeCourse.course_code}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">
            {selectedSubject ? selectedSubject.title : 'Course Subjects & Assignments'}
          </h1>
          <p className="text-sm text-[var(--nx-text-secondary)] mt-0.5">
            {selectedSubject
              ? `Managing assignments for Module ${selectedSubject.module_number} • ${selectedSubject.course_title}`
              : 'Select a subject from your course syllabus to create, publish, and evaluate assignments.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={activeCourseId}
            onChange={(e) => {
              setSelectedSubject(null);
              setAssignments([]);
              setLoadingSubjects(Boolean(e.target.value));
              setActiveCourseId(e.target.value);
            }}
            className="nx-input px-3.5 py-2.5 rounded-xl text-sm font-medium"
            aria-label="Select assigned course"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.course_code ? `${c.course_code} — ${c.title}` : c.title}
              </option>
            ))}
          </select>

          {selectedSubject ? (
            <>
              <button
                type="button"
                onClick={() => setSelectedSubject(null)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-[var(--nx-text-primary)] bg-[var(--nx-elevated)] border border-[var(--nx-border)] hover:border-[#8B5CF6]/40 rounded-xl transition-colors"
              >
                <ArrowLeft className="w-4 h-4" /> All Subjects
              </button>
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl transition-colors"
              >
                <Plus className="w-4 h-4" /> Add Assignment
              </button>
            </>
          ) : null}
        </div>
      </div>

      {/* Stage 1: Subject Cards Directory */}
      {!selectedSubject ? (
        <div className="space-y-5">
          {/* Course Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
              <p className="text-xs font-medium text-[var(--nx-text-secondary)] uppercase tracking-wide">
                Course Subjects
              </p>
              <p className="text-2xl font-bold text-[var(--nx-text-primary)] mt-1">
                {subjects.length}
              </p>
            </div>
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
              <p className="text-xs font-medium text-[var(--nx-text-secondary)] uppercase tracking-wide">
                Active Assignments
              </p>
              <p className="text-2xl font-bold text-[#A78BFA] mt-1">
                {totalSubjectAssignments}
              </p>
            </div>
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
              <p className="text-xs font-medium text-[var(--nx-text-secondary)] uppercase tracking-wide">
                Pending Evaluations
              </p>
              <p className="text-2xl font-bold text-[#F59E0B] mt-1">
                {totalSubjectPending}
              </p>
            </div>
          </div>

          {/* Subject Search */}
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={subjectSearch}
              onChange={(e) => setSubjectSearch(e.target.value)}
              placeholder="Search subjects by module title..."
              className="nx-input w-full pl-10 pr-4 py-2.5 rounded-xl text-sm"
            />
          </div>

          {loadingSubjects ? (
            <Loader text="Loading syllabus subjects..." />
          ) : filteredSubjects.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No Subjects Found"
              description="This course does not have syllabus modules configured yet. Add modules in the Courses section first so assignments can be organized by subject."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredSubjects.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => openSubject(sub)}
                  className="text-left group bg-[var(--nx-card)] border border-[var(--nx-border)] hover:border-[#8B5CF6]/50 rounded-2xl p-5 transition-all flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <span className="px-2.5 py-1 rounded-lg bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30 text-xs font-semibold">
                        Subject {sub.module_number}
                      </span>
                      {sub.duration_hours && (
                        <span className="text-xs text-[var(--nx-text-secondary)] font-medium">
                          {sub.duration_hours}
                        </span>
                      )}
                    </div>
                    <h2 className="text-lg font-bold text-[var(--nx-text-primary)] group-hover:text-[#A78BFA] transition-colors">
                      {sub.title}
                    </h2>
                    <p className="text-xs text-[var(--nx-text-secondary)] mt-1.5 line-clamp-2">
                      {sub.syllabus_content}
                    </p>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-[var(--nx-border)]">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl py-2 px-1">
                        <p className="text-xs text-[var(--nx-text-secondary)]">Published</p>
                        <p className="text-sm font-bold text-[var(--nx-text-primary)]">
                          {sub.published_assignments}
                        </p>
                      </div>
                      <div className="bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl py-2 px-1">
                        <p className="text-xs text-[var(--nx-text-secondary)]">Drafts</p>
                        <p className="text-sm font-bold text-[#F59E0B]">
                          {sub.draft_assignments}
                        </p>
                      </div>
                      <div className="bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl py-2 px-1">
                        <p className="text-xs text-[var(--nx-text-secondary)]">Pending</p>
                        <p className="text-sm font-bold text-[#A78BFA]">
                          {sub.pending_evaluations}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs font-semibold text-[#22D3EE]">
                      <span>
                        {sub.total_submissions} total submissions
                      </span>
                      <span className="group-hover:translate-x-0.5 transition-transform">
                        Manage Assignments →
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Stage 2: Subject Assignments Management */
        <div className="space-y-5">
          {/* Subject Stats Row */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
              <p className="text-xs text-[var(--nx-text-secondary)]">Total Assignments</p>
              <p className="text-xl font-bold text-[var(--nx-text-primary)] mt-0.5">
                {assignments.filter((a) => a.status !== 'archived').length}
              </p>
            </div>
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
              <p className="text-xs text-[var(--nx-text-secondary)]">Published</p>
              <p className="text-xl font-bold text-[#10B981] mt-0.5">
                {assignments.filter((a) => (a.status || 'published') === 'published').length}
              </p>
            </div>
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
              <p className="text-xs text-[var(--nx-text-secondary)]">Drafts</p>
              <p className="text-xl font-bold text-[#F59E0B] mt-0.5">
                {assignments.filter((a) => a.status === 'draft').length}
              </p>
            </div>
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
              <p className="text-xs text-[var(--nx-text-secondary)]">Total Submissions</p>
              <p className="text-xl font-bold text-[var(--nx-text-primary)] mt-0.5">
                {assignments.reduce((s, a) => s + (a.submission_count || 0), 0)}
              </p>
            </div>
            <div className="bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
              <p className="text-xs text-[var(--nx-text-secondary)]">Pending Evaluations</p>
              <p className="text-xl font-bold text-[#A78BFA] mt-0.5">
                {assignments.reduce((s, a) => s + (a.pending_count || 0), 0)}
              </p>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[var(--nx-card)] border border-[var(--nx-border)] rounded-2xl p-4">
            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'published', 'draft', 'closed', 'archived'] as const).map(
                (st) => {
                  if (st === 'archived' && !showArchived) return null;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition-colors ${
                        statusFilter === st
                          ? 'bg-[#8B5CF6] text-white'
                          : 'bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[var(--nx-text-secondary)] hover:text-[var(--nx-text-primary)]'
                      }`}
                    >
                      {st}
                    </button>
                  );
                }
              )}
              <label className="ml-2 inline-flex items-center gap-1.5 text-xs text-[var(--nx-text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setShowArchived(checked);
                    if (selectedSubject) {
                      loadSubjectAssignments(selectedSubject.id, checked);
                    }
                  }}
                  className="checkbox checkbox-xs checkbox-primary"
                />
                Show archived
              </label>
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={assignmentSearch}
                onChange={(e) => setAssignmentSearch(e.target.value)}
                placeholder="Search assignment title..."
                className="nx-input w-full pl-9 pr-3 py-2 rounded-xl text-sm"
              />
            </div>
          </div>

          {/* Assignment List */}
          {loadingAssignments ? (
            <Loader text="Loading assignments..." />
          ) : filteredAssignments.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No Assignments in This Subject Yet"
              description={`Create an assignment for ${selectedSubject.title} with instructions, due date, allowed file types, and attachments.`}
              action={
                <button
                  type="button"
                  onClick={openCreate}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl transition-colors"
                >
                  <Plus className="w-4 h-4" /> Add Assignment
                </button>
              }
            />
          ) : (
            <div className="space-y-3">
              {filteredAssignments.map((a) => {
                const subCount = a.submission_count ?? 0;
                const pendingCount = a.pending_count ?? 0;
                const evaluatedCount = a.evaluated_count ?? 0;
                const totalStudents = a.total_students ?? 0;
                const isDraft = a.status === 'draft';
                const isPublished = (a.status || 'published') === 'published';
                const isClosed = a.status === 'closed';
                const isArchived = a.status === 'archived';

                return (
                  <div
                    key={a.id}
                    className="bg-[var(--nx-card)] border border-[var(--nx-border)] hover:border-[#8B5CF6]/40 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors"
                  >
                    <div className="space-y-2 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <AssignmentStatusBadge status={a.status} />
                        <span className="text-xs font-medium text-[#A78BFA] bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 px-2.5 py-0.5 rounded-full">
                          {selectedSubject.title}
                        </span>
                        <span className="text-xs font-semibold text-[var(--nx-text-primary)] bg-[var(--nx-elevated)] border border-[var(--nx-border)] px-2.5 py-0.5 rounded-full">
                          Max Marks: {a.max_marks}
                        </span>
                        {a.allow_late_submission ? (
                          <span className="text-[11px] font-medium text-[var(--nx-text-secondary)] bg-[var(--nx-elevated)] border border-[var(--nx-border)] px-2 py-0.5 rounded-full">
                            Late Allowed
                          </span>
                        ) : null}
                      </div>

                      <h3 className="text-lg font-bold text-[var(--nx-text-primary)]">
                        {a.title}
                      </h3>
                      {a.description && (
                        <p className="text-sm text-[var(--nx-text-secondary)] line-clamp-2">
                          {a.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[var(--nx-text-secondary)] pt-1">
                        {a.published_at && (
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                            Published{' '}
                            {new Date(a.published_at).toLocaleDateString()}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-[#22D3EE]" />
                          {a.due_date
                            ? `Due ${new Date(a.due_date).toLocaleString()}`
                            : 'No deadline'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-[var(--nx-text-secondary)]" />
                          {subCount}/{totalStudents} submitted • {pendingCount}{' '}
                          pending • {evaluatedCount} evaluated
                        </span>
                        {(a.attachments?.length || 0) > 0 && (
                          <span className="inline-flex items-center gap-1 text-[#22D3EE] font-medium">
                            <Paperclip className="w-3.5 h-3.5" />
                            {a.attachments?.length} attachment
                            {(a.attachments?.length || 0) > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setViewTarget(a)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 bg-[var(--nx-elevated)] border border-[var(--nx-border)] hover:border-[#8B5CF6]/40 text-[var(--nx-text-primary)] text-xs font-semibold rounded-xl"
                      >
                        <Eye className="w-3.5 h-3.5" /> View
                      </button>

                      {!isArchived && (
                        <button
                          type="button"
                          onClick={() => openEdit(a)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-[var(--nx-elevated)] border border-[var(--nx-border)] hover:border-[#8B5CF6]/40 text-[var(--nx-text-primary)] text-xs font-semibold rounded-xl"
                        >
                          <Edit2 className="w-3.5 h-3.5" /> Edit
                        </button>
                      )}

                      {(isDraft || isClosed) && (
                        <button
                          type="button"
                          onClick={() => handleStatusAction(a, 'publish')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-[#10B981] text-xs font-semibold rounded-xl"
                        >
                          <Send className="w-3.5 h-3.5" />{' '}
                          {isClosed ? 'Reopen' : 'Publish'}
                        </button>
                      )}

                      {isPublished && (
                        <button
                          type="button"
                          onClick={() => handleStatusAction(a, 'close')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-[#F59E0B] text-xs font-semibold rounded-xl"
                        >
                          <Lock className="w-3.5 h-3.5" /> Close
                        </button>
                      )}

                      <Link
                        href={`/teacher/submissions?assignment_id=${a.id}&course_id=${a.course_id}&module_id=${a.module_id || selectedSubject.id}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold rounded-xl transition-colors"
                      >
                        <Users className="w-3.5 h-3.5" /> Submissions ({subCount})
                      </Link>

                      {!isArchived && (
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({
                              assignment: a,
                              mode: subCount > 0 ? 'archive' : 'delete',
                            })
                          }
                          title={
                            subCount > 0
                              ? 'Archive assignment (preserves submissions)'
                              : 'Delete assignment'
                          }
                          className="p-2 text-[#F43F5E] hover:bg-rose-500/15 rounded-xl"
                        >
                          {subCount > 0 ? (
                            <Archive className="w-4 h-4" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Assignment Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editing
            ? `Edit Assignment — ${selectedSubject?.title || ''}`
            : `Add Assignment — ${selectedSubject?.title || ''}`
        }
      >
        <form onSubmit={handleSave} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          {selectedSubject && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 flex items-center justify-between text-xs">
              <span className="font-semibold text-[#A78BFA]">
                Subject: Module {selectedSubject.module_number} — {selectedSubject.title}
              </span>
              <span className="text-[#22D3EE]">
                {selectedSubject.course_code || selectedSubject.course_title}
              </span>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
              Assignment Title *
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Assignment 1: Multithreaded Socket Server"
              className="nx-input w-full px-3.5 py-2.5 rounded-xl text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              placeholder="Brief overview of the assignment goals..."
              className="nx-input w-full px-3.5 py-2.5 rounded-xl text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
              Instructions & Grading Rubric
            </label>
            <textarea
              rows={3}
              value={form.instructions}
              onChange={(e) =>
                setForm({ ...form, instructions: e.target.value })
              }
              placeholder="Step-by-step instructions, expected deliverables, naming rules..."
              className="nx-input w-full px-3.5 py-2.5 rounded-xl text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
                Due Date & Time
              </label>
              <input
                type="datetime-local"
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                className="nx-input w-full px-3 py-2.5 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
                Maximum Marks *
              </label>
              <input
                type="number"
                min={1}
                max={1000}
                required
                value={form.max_marks}
                onChange={(e) =>
                  setForm({ ...form, max_marks: Number(e.target.value) })
                }
                className="nx-input w-full px-3 py-2.5 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
                Max Upload Size (MB)
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={form.max_file_size_mb}
                onChange={(e) =>
                  setForm({ ...form, max_file_size_mb: Number(e.target.value) })
                }
                className="nx-input w-full px-3 py-2.5 rounded-xl text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1.5">
              Allowed Submission File Types *
            </label>
            <div className="flex flex-wrap gap-1.5">
              {FILE_TYPE_CHOICES.map((ext) => {
                const selected = form.allowed_file_types.includes(ext);
                return (
                  <button
                    key={ext}
                    type="button"
                    onClick={() => toggleAllowedType(ext)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold uppercase border transition-colors ${
                      selected
                        ? 'bg-[#8B5CF6] text-white border-[#8B5CF6]'
                        : 'bg-[var(--nx-elevated)] text-[var(--nx-text-secondary)] border-[var(--nx-border)] hover:text-[var(--nx-text-primary)]'
                    }`}
                  >
                    .{ext}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
              Assignment Status
            </label>
            <select
              value={form.status}
              onChange={(e) =>
                setForm({
                  ...form,
                  status: e.target.value as 'draft' | 'published' | 'closed',
                })
              }
              className="nx-input w-full px-3.5 py-2.5 rounded-xl text-sm"
            >
              <option value="published">
                Published (Visible to enrolled students immediately)
              </option>
              <option value="draft">
                Draft (Hidden from students until published)
              </option>
              <option value="closed">
                Closed (Visible read-only; no new submissions)
              </option>
            </select>
          </div>

          {/* Existing attachments when editing */}
          {editing?.attachments && editing.attachments.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[var(--nx-text-secondary)]">
                Existing Attachments
              </p>
              {editing.attachments.map((att) => {
                const markedForRemoval = form.remove_attachment_ids.includes(
                  att.id
                );
                return (
                  <div
                    key={att.id}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs ${
                      markedForRemoval
                        ? 'bg-rose-500/15 border-rose-500/30 text-[#F43F5E] line-through'
                        : 'bg-[var(--nx-elevated)] border-[var(--nx-border)] text-[var(--nx-text-primary)]'
                    }`}
                  >
                    <span className="truncate">
                      {att.original_filename} {formatFileSize(att.file_size)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          remove_attachment_ids: markedForRemoval
                            ? prev.remove_attachment_ids.filter(
                                (id) => id !== att.id
                              )
                            : [...prev.remove_attachment_ids, att.id],
                        }))
                      }
                      className="text-xs font-semibold text-[#F43F5E] hover:underline ml-3"
                    >
                      {markedForRemoval ? 'Keep' : 'Remove'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
              Upload Assignment Files (PDF, DOCX, ZIP, Java, Python, C/C++, SQL...)
            </label>
            <label className="flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed border-[var(--nx-border)] hover:border-[#8B5CF6]/60 rounded-xl cursor-pointer bg-[var(--nx-elevated)] text-xs font-medium text-[var(--nx-text-primary)] transition-colors">
              <Upload className="w-4 h-4 text-[#A78BFA]" />
              <span>Choose one or multiple files</span>
              <input
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  if (files.length > 0) {
                    setForm((prev) => ({
                      ...prev,
                      files: [...prev.files, ...files],
                    }));
                  }
                }}
              />
            </label>
            {form.files.length > 0 && (
              <div className="mt-2 space-y-1">
                {form.files.map((f, idx) => (
                  <div
                    key={`${f.name}-${idx}`}
                    className="flex items-center justify-between px-3 py-1.5 bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 text-[#A78BFA] rounded-lg text-xs"
                  >
                    <span className="truncate">
                      {f.name} ({formatFileSize(f.size)})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          files: prev.files.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-[#A78BFA] hover:text-[#F43F5E]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2.5 text-sm text-[var(--nx-text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={form.allow_late_submission}
                onChange={(e) =>
                  setForm({ ...form, allow_late_submission: e.target.checked })
                }
                className="checkbox checkbox-primary checkbox-sm"
              />
              Allow late submissions after deadline
            </label>

            <label className="flex items-center gap-2.5 text-sm text-[var(--nx-text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={form.allow_resubmission}
                onChange={(e) =>
                  setForm({ ...form, allow_resubmission: e.target.checked })
                }
                className="checkbox checkbox-primary checkbox-sm"
              />
              Allow students to submit updated versions before evaluation
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-[var(--nx-text-primary)] bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#8B5CF6] hover:bg-[#7C3AED] rounded-xl disabled:opacity-60 transition-colors"
            >
              {saving
                ? 'Saving...'
                : editing
                  ? 'Update Assignment'
                  : form.status === 'draft'
                    ? 'Save Draft'
                    : 'Publish Assignment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Assignment Details Modal */}
      <Modal
        isOpen={Boolean(viewTarget)}
        onClose={() => setViewTarget(null)}
        title={viewTarget?.title || 'Assignment Details'}
      >
        {viewTarget && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <AssignmentStatusBadge status={viewTarget.status} />
              <span className="px-2.5 py-0.5 bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[var(--nx-text-primary)] rounded-full text-xs font-semibold">
                Max Marks: {viewTarget.max_marks}
              </span>
              <span className="px-2.5 py-0.5 bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[var(--nx-text-primary)] rounded-full text-xs font-semibold">
                Max File: {viewTarget.max_file_size_mb ?? 10} MB
              </span>
            </div>

            {viewTarget.description && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--nx-text-secondary)] mb-1">
                  Description
                </h4>
                <p className="text-sm text-[var(--nx-text-primary)] whitespace-pre-wrap">
                  {viewTarget.description}
                </p>
              </div>
            )}

            {viewTarget.instructions && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--nx-text-secondary)] mb-1">
                  Instructions
                </h4>
                <p className="text-sm text-[var(--nx-text-primary)] whitespace-pre-wrap bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl p-3">
                  {viewTarget.instructions}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[var(--nx-elevated)] rounded-xl p-3 border border-[var(--nx-border)]">
              <div className="flex items-center gap-2 text-[var(--nx-text-secondary)]">
                <Clock className="w-4 h-4 text-[#22D3EE]" />
                <span>
                  Due:{' '}
                  {viewTarget.due_date
                    ? new Date(viewTarget.due_date).toLocaleString()
                    : 'No deadline'}
                </span>
              </div>
              <div className="text-[var(--nx-text-secondary)]">
                Allowed Types:{' '}
                <span className="font-semibold uppercase text-[var(--nx-text-primary)]">
                  {(viewTarget.allowed_file_types || DEFAULT_ALLOWED_TYPES).join(
                    ', '
                  )}
                </span>
              </div>
            </div>

            {((viewTarget.attachments && viewTarget.attachments.length > 0) ||
              viewTarget.attachment_url) && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--nx-text-secondary)]">
                  Attached Files
                </h4>
                {viewTarget.attachments && viewTarget.attachments.length > 0 ? (
                  viewTarget.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={toProtectedDownloadUrl(att.file_url, true) || '#'}
                      className="flex items-center justify-between px-3.5 py-2.5 bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 border border-[#8B5CF6]/30 text-[#A78BFA] rounded-xl text-xs font-semibold transition-colors"
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <Paperclip className="w-3.5 h-3.5 shrink-0" />
                        {att.original_filename} {formatFileSize(att.file_size)}
                      </span>
                      <Download className="w-4 h-4 shrink-0" />
                    </a>
                  ))
                ) : (
                  <a
                    href={
                      toProtectedDownloadUrl(viewTarget.attachment_url, true) ||
                      '#'
                    }
                    className="flex items-center justify-between px-3.5 py-2.5 bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 border border-[#8B5CF6]/30 text-[#A78BFA] rounded-xl text-xs font-semibold transition-colors"
                  >
                    <span>Download Attachment</span>
                    <Download className="w-4 h-4" />
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDeleteOrArchive}
        loading={deleting}
        title={
          deleteTarget?.mode === 'archive'
            ? 'Archive Assignment'
            : 'Delete Assignment'
        }
        message={
          deleteTarget?.mode === 'archive'
            ? `"${deleteTarget.assignment.title}" already has student submissions. Archiving hides it from active lists while preserving all student submissions and grades.`
            : `Are you sure you want to permanently delete "${deleteTarget?.assignment.title}"?`
        }
        confirmText={deleteTarget?.mode === 'archive' ? 'Archive' : 'Delete'}
      />
    </div>
  );
}
