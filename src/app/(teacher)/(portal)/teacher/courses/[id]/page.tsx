'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { toast } from 'react-toastify';
import {
  ArrowLeft,
  UserPlus,
  Trash2,
  Users,
  Mail,
  Calendar,
  BookOpen,
  Layers,
  Plus,
  Edit2,
  Clock,
} from 'lucide-react';
import { apiClient, extractErrorMessage, getFileUrl } from '@/lib/api/client';
import { Course, CourseModule, EnrolledStudent } from '@/types';
import Loader from '@/components/common/Loader';
import Modal from '@/components/common/Modal';
import ConfirmDialog from '@/components/common/ConfirmDialog';

const initialModuleForm = {
  module_number: '',
  title: '',
  duration_hours: '',
  syllabus_content: '',
};

export default function TeacherCourseDetailsPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [course, setCourse] = useState<Course | null>(null);
  const [modules, setModules] = useState<CourseModule[]>([]);
  const [loading, setLoading] = useState(true);
  const [studentEmail, setStudentEmail] = useState('');
  const [adding, setAdding] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<EnrolledStudent | null>(
    null
  );
  const [removing, setRemoving] = useState(false);

  const [modModalOpen, setModModalOpen] = useState(false);
  const [editingMod, setEditingMod] = useState<CourseModule | null>(null);
  const [modForm, setModForm] = useState(initialModuleForm);
  const [savingMod, setSavingMod] = useState(false);
  const [deleteModTarget, setDeleteModTarget] = useState<CourseModule | null>(
    null
  );
  const [deletingMod, setDeletingMod] = useState(false);

  const fetchDetails = useCallback(async () => {
    try {
      const [cRes, mRes] = await Promise.all([
        apiClient.get<Course>(`/courses/${id}`),
        apiClient
          .get<CourseModule[]>(`/courses/${id}/modules`)
          .catch(() => ({ success: false, data: [] as CourseModule[] })),
      ]);
      if (cRes.success && cRes.data) setCourse(cRes.data);
      if (mRes.success && mRes.data) setModules(mRes.data);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load course details'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [cRes, mRes] = await Promise.all([
          apiClient.get<Course>(`/courses/${id}`),
          apiClient
            .get<CourseModule[]>(`/courses/${id}/modules`)
            .catch(() => ({ success: false, data: [] as CourseModule[] })),
        ]);
        if (active && cRes.success && cRes.data) setCourse(cRes.data);
        if (active && mRes.success && mRes.data) setModules(mRes.data);
      } catch (err) {
        if (active) {
          toast.error(extractErrorMessage(err, 'Failed to load course details'));
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentEmail.trim()) return;
    setAdding(true);
    try {
      const res = await apiClient.post<EnrolledStudent[]>(
        `/courses/${id}/students`,
        { email: studentEmail.trim() }
      );
      toast.success('Student added to course');
      setStudentEmail('');
      setCourse((prev) =>
        prev
          ? {
              ...prev,
              enrolled_students: res.data,
              student_count: res.data?.length || prev.student_count,
            }
          : prev
      );
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to add student'));
    } finally {
      setAdding(false);
    }
  };

  const handleRemoveStudent = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      await apiClient.delete(`/courses/${id}/students/${removeTarget.id}`);
      toast.success('Student removed from course');
      setRemoveTarget(null);
      fetchDetails();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to remove student'));
    } finally {
      setRemoving(false);
    }
  };

  const openCreateMod = () => {
    setEditingMod(null);
    setModForm({
      ...initialModuleForm,
      module_number: String(modules.length + 1),
    });
    setModModalOpen(true);
  };

  const openEditMod = (mod: CourseModule) => {
    setEditingMod(mod);
    setModForm({
      module_number: String(mod.module_number || ''),
      title: mod.title || '',
      duration_hours: mod.duration_hours || '',
      syllabus_content: mod.syllabus_content || '',
    });
    setModModalOpen(true);
  };

  const handleSaveMod = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMod(true);
    try {
      const payload = {
        module_number: modForm.module_number
          ? parseInt(modForm.module_number, 10)
          : undefined,
        title: modForm.title.trim(),
        duration_hours: modForm.duration_hours.trim() || null,
        syllabus_content: modForm.syllabus_content.trim(),
      };
      if (editingMod) {
        await apiClient.put(
          `/courses/${id}/modules/${editingMod.id}`,
          payload
        );
        toast.success('Module updated');
      } else {
        await apiClient.post(`/courses/${id}/modules`, payload);
        toast.success('Module added');
      }
      setModModalOpen(false);
      fetchDetails();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save module'));
    } finally {
      setSavingMod(false);
    }
  };

  const handleDeleteMod = async () => {
    if (!deleteModTarget) return;
    setDeletingMod(true);
    try {
      await apiClient.delete(`/courses/${id}/modules/${deleteModTarget.id}`);
      toast.success('Module deleted');
      setDeleteModTarget(null);
      fetchDetails();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete module'));
    } finally {
      setDeletingMod(false);
    }
  };

  if (loading) return <Loader text="Loading course details..." />;
  if (!course) {
    return (
      <div className="text-center py-12 bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)]">
        <p className="text-[var(--nx-text-secondary)]">Course not found.</p>
        <Link
          href="/teacher/courses"
          className="text-[#22D3EE] text-sm font-medium mt-2 inline-block hover:underline"
        >
          Back to Courses
        </Link>
      </div>
    );
  }

  const students = course.enrolled_students || [];

  return (
    <div className="space-y-6">
      <Link
        href="/teacher/courses"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--nx-text-secondary)] hover:text-[#22D3EE] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Courses
      </Link>

      <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] overflow-hidden">
        <div className="p-6 sm:p-8 flex flex-col md:flex-row gap-6">
          <div className="w-full md:w-56 h-36 rounded-xl bg-white/95 border border-[var(--nx-border)] p-3 overflow-hidden flex items-center justify-center shrink-0">
            {course.thumbnail_url ? (
              <img
                src={getFileUrl(course.thumbnail_url) || ''}
                alt={course.title}
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <BookOpen className="w-12 h-12 text-[#8B5CF6]" />
            )}
          </div>

          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="px-2.5 py-0.5 rounded-lg bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30 text-xs font-semibold">
                {course.course_code}
              </span>
              {course.category && (
                <span className="px-2.5 py-0.5 rounded-lg bg-[var(--nx-elevated)] text-[var(--nx-text-secondary)] border border-[var(--nx-border)] text-xs font-medium">
                  {course.category}
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">
              {course.title}
            </h1>
            <p className="text-sm text-[var(--nx-text-secondary)] mt-2 leading-relaxed">
              {course.description || 'No description provided.'}
            </p>
            <div className="flex flex-wrap items-center gap-5 mt-4 text-xs text-[var(--nx-text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#22D3EE]" />
                {students.length} Enrolled Students
              </span>
              {course.created_at && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[var(--nx-text-secondary)]" />
                  Created {new Date(course.created_at).toLocaleDateString()}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Course Modules & Syllabus */}
      <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-[var(--nx-text-primary)] flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#A78BFA]" />
              Course Modules & Syllabus ({modules.length})
            </h2>
            <p className="text-sm text-[var(--nx-text-secondary)]">
              Define structured modules and syllabus topics for students
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateMod}
            className="px-4 py-2 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl inline-flex items-center gap-1.5 self-start sm:self-auto transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Module
          </button>
        </div>

        {modules.length === 0 ? (
          <div className="text-center py-8 text-sm text-[var(--nx-text-secondary)] border border-dashed border-[var(--nx-border)] rounded-xl">
            No modules added yet. Click &ldquo;Add Module&rdquo; to add the
            syllabus.
          </div>
        ) : (
          <div className="space-y-3">
            {modules.map((mod) => (
              <div
                key={mod.id}
                className="p-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-elevated)] space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg bg-[#8B5CF6] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {mod.module_number}
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--nx-text-primary)]">
                        {mod.title}
                      </h3>
                      {mod.duration_hours && (
                        <span className="inline-flex items-center gap-1 text-xs text-[var(--nx-text-secondary)]">
                          <Clock className="w-3 h-3 text-[#22D3EE]" />
                          {mod.duration_hours}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditMod(mod)}
                      className="p-1.5 rounded-lg text-[var(--nx-text-secondary)] hover:text-[#A78BFA] hover:bg-[#8B5CF6]/15 transition-colors"
                      title="Edit module"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteModTarget(mod)}
                      className="p-1.5 rounded-lg text-[var(--nx-text-secondary)] hover:text-[#F43F5E] hover:bg-rose-500/15 transition-colors"
                      title="Delete module"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-[var(--nx-text-secondary)] whitespace-pre-line pl-11 leading-relaxed">
                  {mod.syllabus_content}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Student + Enrolled Students */}
      <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-lg font-semibold text-[var(--nx-text-primary)]">
              Enrolled Students
            </h2>
            <p className="text-sm text-[var(--nx-text-secondary)]">
              Add students by email or manage current roster
            </p>
          </div>

          <form
            onSubmit={handleAddStudent}
            className="flex flex-col sm:flex-row gap-2 w-full md:w-auto"
          >
            <div className="relative flex-1 min-w-0 md:w-64">
              <Mail className="w-4 h-4 text-[var(--nx-text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={studentEmail}
                onChange={(e) => setStudentEmail(e.target.value)}
                placeholder="student@nexora.edu"
                className="nx-input w-full pl-9 pr-3 py-2.5 rounded-xl text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={adding}
              className="px-4 min-h-11 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60 transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              {adding ? 'Adding...' : 'Add Student'}
            </button>
          </form>
        </div>

        {students.length === 0 ? (
          <div className="text-center py-10 text-sm text-[var(--nx-text-secondary)] border border-dashed border-[var(--nx-border)] rounded-xl">
            No students enrolled in this course yet.
          </div>
        ) : (
          <>
            <div className="md:hidden divide-y divide-[var(--nx-border)] border border-[var(--nx-border)] rounded-xl overflow-hidden">
              {students.map((st) => (
                <div
                  key={st.id}
                  className="p-3.5 flex items-center justify-between gap-3 bg-[var(--nx-elevated)]"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-[var(--nx-text-primary)] truncate">
                      {st.full_name}
                    </p>
                    <p className="text-xs text-[var(--nx-text-secondary)] truncate">{st.email}</p>
                    <p className="text-[11px] text-[var(--nx-text-secondary)] mt-0.5">
                      Enrolled {new Date(st.enrolled_at).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRemoveTarget(st)}
                    className="min-h-10 min-w-10 inline-flex items-center justify-center rounded-xl text-[var(--nx-text-secondary)] hover:text-[#F43F5E] hover:bg-rose-500/15 transition-colors shrink-0"
                    title="Remove student"
                    aria-label={`Remove ${st.full_name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--nx-border)] text-xs font-semibold text-[var(--nx-text-secondary)] uppercase">
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Enrolled Date</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--nx-border)] text-sm">
                {students.map((st) => (
                  <tr key={st.id} className="hover:bg-[var(--nx-elevated)]/60">
                    <td className="py-3 px-4 font-medium text-[var(--nx-text-primary)]">
                      {st.full_name}
                    </td>
                    <td className="py-3 px-4 text-[var(--nx-text-secondary)]">{st.email}</td>
                    <td className="py-3 px-4 text-[var(--nx-text-secondary)]">
                      {new Date(st.enrolled_at).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setRemoveTarget(st)}
                        className="p-1.5 rounded-lg text-[var(--nx-text-secondary)] hover:text-[#F43F5E] hover:bg-rose-500/15 transition-colors"
                        title="Remove student"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        isOpen={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={handleRemoveStudent}
        loading={removing}
        title="Remove Student"
        message={`Remove ${removeTarget?.full_name} from ${course.title}?`}
        confirmText="Remove"
      />

      <Modal
        isOpen={modModalOpen}
        onClose={() => setModModalOpen(false)}
        title={editingMod ? 'Edit Course Module' : 'Add Course Module'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveMod} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
                Module # *
              </label>
              <input
                type="number"
                min="1"
                required
                value={modForm.module_number}
                onChange={(e) =>
                  setModForm({ ...modForm, module_number: e.target.value })
                }
                className="nx-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
                Duration (optional)
              </label>
              <input
                type="text"
                value={modForm.duration_hours}
                onChange={(e) =>
                  setModForm({ ...modForm, duration_hours: e.target.value })
                }
                placeholder="e.g., 60 Hours"
                className="nx-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
              Module Title *
            </label>
            <input
              type="text"
              required
              value={modForm.title}
              onChange={(e) =>
                setModForm({ ...modForm, title: e.target.value })
              }
              placeholder="e.g., Android Programming"
              className="nx-input w-full px-3.5 py-2.5 rounded-xl text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
              Syllabus Topics *
            </label>
            <textarea
              rows={5}
              required
              value={modForm.syllabus_content}
              onChange={(e) =>
                setModForm({ ...modForm, syllabus_content: e.target.value })
              }
              placeholder="Enter topics and subtopics covered in this module..."
              className="nx-input w-full px-3.5 py-2.5 rounded-xl text-sm"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-[var(--nx-text-primary)] bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingMod}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#8B5CF6] hover:bg-[#7C3AED] rounded-xl disabled:opacity-60 transition-colors"
            >
              {savingMod
                ? 'Saving...'
                : editingMod
                  ? 'Update Module'
                  : 'Add Module'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteModTarget)}
        onClose={() => setDeleteModTarget(null)}
        onConfirm={handleDeleteMod}
        loading={deletingMod}
        title="Delete Module"
        message={`Are you sure you want to delete Module ${deleteModTarget?.module_number}: "${deleteModTarget?.title}"?`}
        confirmText="Delete"
      />
    </div>
  );
}
