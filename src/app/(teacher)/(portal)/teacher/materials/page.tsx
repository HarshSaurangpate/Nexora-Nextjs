'use client';

import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import {
  Plus,
  FolderOpen,
  FileText,
  Link as LinkIcon,
  Edit2,
  Trash2,
  ExternalLink,
} from 'lucide-react';
import { apiClient, extractErrorMessage, getFileUrl } from '@/lib/api/client';
import { useAuth } from '@/contexts/AuthContext';
import { Course, MaterialType, StudyMaterial } from '@/types';
import Loader from '@/components/common/Loader';
import Modal from '@/components/common/Modal';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import EmptyState from '@/components/common/EmptyState';

const initialForm = {
  course_id: '',
  title: '',
  description: '',
  topic: '',
  material_type: 'pdf' as MaterialType,
  external_link: '',
  file: null as File | null,
};

export default function TeacherStudyMaterialsPage() {
  const { selectedCourse } = useAuth();
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseFilter, setCourseFilter] = useState(
    selectedCourse?.id ? String(selectedCourse.id) : ''
  );
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StudyMaterial | null>(null);
  const [form, setForm] = useState(initialForm);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<StudyMaterial | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = async () => {
    try {
      const [mRes, cRes] = await Promise.all([
        apiClient.get<StudyMaterial[]>('/materials'),
        apiClient.get<Course[]>('/courses'),
      ]);
      if (mRes.success) setMaterials(mRes.data || []);
      if (cRes.success) setCourses(cRes.data || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load study materials'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [mRes, cRes] = await Promise.all([
          apiClient.get<StudyMaterial[]>('/materials'),
          apiClient.get<Course[]>('/courses'),
        ]);
        if (active && mRes.success) setMaterials(mRes.data || []);
        if (active && cRes.success) setCourses(cRes.data || []);
      } catch (err) {
        if (active) {
          toast.error(extractErrorMessage(err, 'Failed to load study materials'));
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

  const openEdit = (m: StudyMaterial) => {
    setEditing(m);
    setForm({
      course_id: String(m.course_id),
      title: m.title || '',
      description: m.description || '',
      topic: m.topic || '',
      material_type: (m.material_type || 'pdf') as MaterialType,
      external_link: m.external_link || '',
      file: null,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('course_id', form.course_id);
      fd.append('title', form.title.trim());
      fd.append('description', form.description.trim());
      fd.append('topic', form.topic.trim());
      fd.append('material_type', form.material_type);
      if (form.external_link.trim()) {
        fd.append('external_link', form.external_link.trim());
      }
      if (form.file) fd.append('file', form.file);

      if (editing) {
        await apiClient.put(`/materials/${editing.id}`, fd);
        toast.success('Material updated');
      } else {
        await apiClient.post('/materials', fd);
        toast.success('Material uploaded');
      }
      setModalOpen(false);
      fetchData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save material'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiClient.delete(`/materials/${deleteTarget.id}`);
      toast.success('Material deleted');
      setDeleteTarget(null);
      fetchData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete material'));
    } finally {
      setDeleting(false);
    }
  };

  const filtered = courseFilter
    ? materials.filter((m) => String(m.course_id) === String(courseFilter))
    : materials;

  if (loading) return <Loader text="Loading study materials..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">Study Materials</h1>
          <p className="text-sm text-[var(--nx-text-secondary)] mt-0.5">
            Upload PDFs, lecture notes, and share external learning resources
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          disabled={courses.length === 0}
          className="px-4 py-2.5 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl flex items-center gap-2 disabled:opacity-50 self-start sm:self-auto transition-colors"
        >
          <Plus className="w-4 h-4" />
          Upload Material
        </button>
      </div>

      <div>
        <select
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          className="nx-input px-3.5 py-2 rounded-xl text-sm"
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
          icon={FolderOpen}
          title="No study materials yet"
          description="Upload documents or add external links for your students."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((m) => (
            <div
              key={m.id}
              className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] hover:border-[#8B5CF6]/40 p-5 flex flex-col justify-between transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30 text-xs font-semibold">
                    {m.course_title}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(m)}
                      className="p-1.5 rounded-lg text-[var(--nx-text-secondary)] hover:text-[#A78BFA] hover:bg-[#8B5CF6]/15 transition-colors"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(m)}
                      className="p-1.5 rounded-lg text-[var(--nx-text-secondary)] hover:text-[#F43F5E] hover:bg-rose-500/15 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 mt-3">
                  {m.material_type === 'link' || m.material_type === 'video' ? (
                    <LinkIcon className="w-4 h-4 text-[#22D3EE] shrink-0" />
                  ) : (
                    <FileText className="w-4 h-4 text-[#A78BFA] shrink-0" />
                  )}
                  <h3 className="text-base font-semibold text-[var(--nx-text-primary)] line-clamp-1">
                    {m.title}
                  </h3>
                </div>

                {m.topic && (
                  <p className="text-xs text-[var(--nx-text-secondary)] mt-1">
                    Topic: {m.topic}
                  </p>
                )}
                <p className="text-sm text-[var(--nx-text-secondary)] mt-2 line-clamp-2">
                  {m.description || 'No description'}
                </p>
              </div>

              <div className="pt-4 mt-4 border-t border-[var(--nx-border)] flex items-center justify-between text-xs">
                <span className="uppercase font-medium text-[var(--nx-text-secondary)]">
                  {m.material_type}
                </span>
                <div className="flex gap-3">
                  {m.file_url && (
                    <a
                      href={getFileUrl(m.file_url) || '#'}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#22D3EE] font-semibold hover:underline inline-flex items-center gap-1"
                    >
                      Open File <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {m.external_link && (
                    <a
                      href={m.external_link}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#22D3EE] font-semibold hover:underline inline-flex items-center gap-1"
                    >
                      Visit Link <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Study Material' : 'Upload Study Material'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
              Course *
            </label>
            <select
              required
              value={form.course_id}
              onChange={(e) => setForm({ ...form, course_id: e.target.value })}
              className="nx-input w-full px-3.5 py-2.5 rounded-xl text-sm"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.course_code} — {c.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
              Title *
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="nx-input w-full px-3.5 py-2.5 rounded-xl text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
                Type
              </label>
              <select
                value={form.material_type}
                onChange={(e) =>
                  setForm({
                    ...form,
                    material_type: e.target.value as MaterialType,
                  })
                }
                className="nx-input w-full px-3 py-2.5 rounded-xl text-sm"
              >
                <option value="pdf">PDF</option>
                <option value="document">Document</option>
                <option value="video">Video</option>
                <option value="link">External Link</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
                Topic
              </label>
              <input
                type="text"
                value={form.topic}
                onChange={(e) => setForm({ ...form, topic: e.target.value })}
                placeholder="e.g., Week 1"
                className="nx-input w-full px-3 py-2.5 rounded-xl text-sm"
              />
            </div>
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
              className="nx-input w-full px-3.5 py-2.5 rounded-xl text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
              Upload File (PDF, Doc, PPT, Image, MP4, ZIP)
            </label>
            <input
              type="file"
              onChange={(e) =>
                setForm({ ...form, file: e.target.files?.[0] || null })
              }
              className="w-full text-sm text-[var(--nx-text-secondary)] file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#8B5CF6]/15 file:text-[#A78BFA]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
              External Resource Link (optional)
            </label>
            <input
              type="url"
              value={form.external_link}
              onChange={(e) =>
                setForm({ ...form, external_link: e.target.value })
              }
              placeholder="https://..."
              className="nx-input w-full px-3.5 py-2.5 rounded-xl text-sm"
            />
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
                  ? 'Update Material'
                  : 'Upload Material'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Study Material"
        message={`Are you sure you want to delete "${deleteTarget?.title}"?`}
        confirmText="Delete"
      />
    </div>
  );
}
