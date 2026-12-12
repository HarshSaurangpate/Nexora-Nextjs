'use client';

import React, { useState, useEffect } from 'react';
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
} from 'lucide-react';
import { apiClient, extractErrorMessage, getFileUrl } from '@/lib/api/client';
import { useAuth } from '@/contexts/AuthContext';
import { Assignment, Course } from '@/types';
import Loader from '@/components/common/Loader';
import Modal from '@/components/common/Modal';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import EmptyState from '@/components/common/EmptyState';

const initialForm = {
  course_id: '',
  title: '',
  description: '',
  instructions: '',
  due_date: '',
  max_marks: 100,
  allow_late_submission: false,
  file: null as File | null,
};

export default function TeacherAssignmentsPage() {
  const { selectedCourse } = useAuth();
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseFilter, setCourseFilter] = useState(
    selectedCourse?.id ? String(selectedCourse.id) : ''
  );
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Assignment | null>(null);
  const [form, setForm] = useState(initialForm);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Assignment | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = async () => {
    try {
      const [aRes, cRes] = await Promise.all([
        apiClient.get<Assignment[]>('/assignments'),
        apiClient.get<Course[]>('/courses'),
      ]);
      if (aRes.success) setAssignments(aRes.data || []);
      if (cRes.success) setCourses(cRes.data || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load assignments'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [aRes, cRes] = await Promise.all([
          apiClient.get<Assignment[]>('/assignments'),
          apiClient.get<Course[]>('/courses'),
        ]);
        if (active && aRes.success) setAssignments(aRes.data || []);
        if (active && cRes.success) setCourses(cRes.data || []);
      } catch (err) {
        if (active) {
          toast.error(extractErrorMessage(err, 'Failed to load assignments'));
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...initialForm,
      course_id: String(
        courseFilter || selectedCourse?.id || courses[0]?.id || ''
      ),
    });
    setModalOpen(true);
  };

  const openEdit = (item: Assignment) => {
    setEditing(item);
    setForm({
      course_id: String(item.course_id),
      title: item.title || '',
      description: item.description || '',
      instructions: item.instructions || '',
      due_date: item.due_date
        ? new Date(item.due_date).toISOString().slice(0, 16)
        : '',
      max_marks: item.max_marks || 100,
      allow_late_submission: Boolean(item.allow_late_submission),
      file: null,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      if (!editing) fd.append('course_id', form.course_id);
      fd.append('title', form.title.trim());
      fd.append('description', form.description.trim());
      fd.append('instructions', form.instructions.trim());
      if (form.due_date) {
        fd.append('due_date', new Date(form.due_date).toISOString());
      }
      fd.append('max_marks', String(form.max_marks));
      fd.append(
        'allow_late_submission',
        form.allow_late_submission ? 'true' : 'false'
      );
      if (form.file) fd.append('file', form.file);

      if (editing) {
        await apiClient.put(`/assignments/${editing.id}`, fd);
        toast.success('Assignment updated');
      } else {
        await apiClient.post('/assignments', fd);
        toast.success('Assignment created');
      }
      setModalOpen(false);
      fetchData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save assignment'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiClient.delete(`/assignments/${deleteTarget.id}`);
      toast.success('Assignment deleted');
      setDeleteTarget(null);
      fetchData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete assignment'));
    } finally {
      setDeleting(false);
    }
  };

  const filtered = courseFilter
    ? assignments.filter((a) => String(a.course_id) === String(courseFilter))
    : assignments;

  if (loading) return <Loader text="Loading assignments..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Assignments</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Create assignments, attach instructions, and track deadlines
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          disabled={courses.length === 0}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl flex items-center gap-2 transition-colors disabled:opacity-50 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Assignment
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <select
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          className="px-3.5 py-2 bg-white rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
        >
          <option value="">All Courses</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.course_code} — {c.title}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No assignments found"
          description={
            courses.length === 0
              ? 'Create a course first before adding assignments.'
              : 'Create an assignment for your students to complete.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((a) => (
            <div
              key={a.id}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-block px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold mb-2">
                      {a.course_title}
                    </span>
                    <h3 className="text-base font-semibold text-slate-900">
                      {a.title}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(a)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50"
                      title="Edit"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(a)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <p className="text-sm text-slate-600 mt-2 line-clamp-2">
                  {a.description || a.instructions || 'No description'}
                </p>

                {a.attachment_url && (
                  <a
                    href={getFileUrl(a.attachment_url) || '#'}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:underline mt-2"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                    Instruction Attachment
                  </a>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-4 mt-4 border-t border-slate-100 text-xs text-slate-500">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    {a.due_date
                      ? new Date(a.due_date).toLocaleDateString()
                      : 'No deadline'}
                  </span>
                  <span>Max: {a.max_marks} pts</span>
                </div>

                <Link
                  href={`/teacher/submissions?assignment_id=${a.id}`}
                  className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  <Users className="w-3.5 h-3.5" />
                  {a.submission_count || 0} submissions
                  {Number(a.pending_count) > 0 && (
                    <span className="ml-1 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px]">
                      {a.pending_count} pending
                    </span>
                  )}
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Assignment' : 'Create Assignment'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {!editing && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Course *
              </label>
              <select
                required
                value={form.course_id}
                onChange={(e) =>
                  setForm({ ...form, course_id: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.course_code} — {c.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Title *
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Instructions
            </label>
            <textarea
              rows={3}
              value={form.instructions}
              onChange={(e) =>
                setForm({ ...form, instructions: e.target.value })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Due Date
              </label>
              <input
                type="datetime-local"
                value={form.due_date}
                onChange={(e) =>
                  setForm({ ...form, due_date: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Max Marks *
              </label>
              <input
                type="number"
                min="1"
                required
                value={form.max_marks}
                onChange={(e) =>
                  setForm({ ...form, max_marks: Number(e.target.value) })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Attach Instruction File (optional)
            </label>
            <input
              type="file"
              onChange={(e) =>
                setForm({ ...form, file: e.target.files?.[0] || null })
              }
              className="w-full text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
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

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-60"
            >
              {saving
                ? 'Saving...'
                : editing
                  ? 'Update Assignment'
                  : 'Create Assignment'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Assignment"
        message={`Are you sure you want to delete "${deleteTarget?.title}"?`}
        confirmText="Delete"
      />
    </div>
  );
}
