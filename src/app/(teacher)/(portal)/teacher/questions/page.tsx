'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-toastify';
import { Plus, HelpCircle, Edit2, Trash2 } from 'lucide-react';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import { useAuth } from '@/contexts/AuthContext';
import { Course, Question, QuestionDifficulty, QuestionOption } from '@/types';
import Loader from '@/components/common/Loader';
import Modal from '@/components/common/Modal';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import EmptyState from '@/components/common/EmptyState';

const initialForm = {
  course_id: '',
  question_text: '',
  option_a: '',
  option_b: '',
  option_c: '',
  option_d: '',
  correct_answer: 'A' as QuestionOption,
  difficulty: 'medium' as QuestionDifficulty,
  topic: '',
  explanation: '',
};

export default function TeacherQuestionsPage() {
  const { selectedCourse } = useAuth();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [filters, setFilters] = useState({
    course_id: selectedCourse?.id ? String(selectedCourse.id) : '',
    difficulty: '',
    topic: '',
  });
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Question | null>(null);
  const [form, setForm] = useState(initialForm);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Question | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchQuestions = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.course_id) params.append('course_id', filters.course_id);
      if (filters.difficulty) params.append('difficulty', filters.difficulty);
      if (filters.topic) params.append('topic', filters.topic);
      const res = await apiClient.get<Question[]>(
        `/quizzes/questions/all?${params.toString()}`
      );
      if (res.success) setQuestions(res.data || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load questions'));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiClient.get<Course[]>('/courses');
        if (res.success) setCourses(res.data || []);
      } catch {
        // ignore
      }
    })();
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const params = new URLSearchParams();
        if (filters.course_id) params.append('course_id', filters.course_id);
        if (filters.difficulty) params.append('difficulty', filters.difficulty);
        if (filters.topic) params.append('topic', filters.topic);
        const res = await apiClient.get<Question[]>(
          `/quizzes/questions/all?${params.toString()}`
        );
        if (active && res.success) setQuestions(res.data || []);
      } catch (err) {
        if (active) {
          toast.error(extractErrorMessage(err, 'Failed to load questions'));
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [filters]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...initialForm,
      course_id: String(
        filters.course_id || selectedCourse?.id || courses[0]?.id || ''
      ),
    });
    setModalOpen(true);
  };

  const openEdit = (q: Question) => {
    setEditing(q);
    setForm({
      course_id: String(q.course_id),
      question_text: q.question_text || '',
      option_a: q.option_a || '',
      option_b: q.option_b || '',
      option_c: q.option_c || '',
      option_d: q.option_d || '',
      correct_answer: (q.correct_answer || 'A') as QuestionOption,
      difficulty: (q.difficulty || 'medium') as QuestionDifficulty,
      topic: q.topic || '',
      explanation: q.explanation || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form, course_id: parseInt(form.course_id, 10) };
      if (editing) {
        await apiClient.put(`/quizzes/questions/${editing.id}`, payload);
        toast.success('Question updated');
      } else {
        await apiClient.post('/quizzes/questions', payload);
        toast.success('Question created');
      }
      setModalOpen(false);
      fetchQuestions();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save question'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiClient.delete(`/quizzes/questions/${deleteTarget.id}`);
      toast.success('Question deleted');
      setDeleteTarget(null);
      fetchQuestions();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete question'));
    } finally {
      setDeleting(false);
    }
  };

  const diffBadge = (d: string) => {
    if (d === 'easy') return 'bg-emerald-500/15 text-[#10B981] border border-emerald-500/30';
    if (d === 'hard') return 'bg-rose-500/15 text-[#F43F5E] border border-rose-500/30';
    return 'bg-amber-500/15 text-[#F59E0B] border border-amber-500/30';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">Question Bank</h1>
          <p className="text-sm text-[var(--nx-text-secondary)] mt-0.5">
            Build reusable multiple-choice questions organized by course, topic,
            and difficulty
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          disabled={courses.length === 0}
          className="px-4 py-2.5 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl flex items-center gap-2 disabled:opacity-50 self-start sm:self-auto transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Question
        </button>
      </div>

      <div className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-4 flex flex-wrap gap-3">
        <select
          value={filters.course_id}
          onChange={(e) =>
            setFilters({ ...filters, course_id: e.target.value })
          }
          className="nx-input px-3.5 py-2 rounded-xl text-sm"
        >
          <option value="">All Courses</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.course_code} — {c.title}
            </option>
          ))}
        </select>

        <select
          value={filters.difficulty}
          onChange={(e) =>
            setFilters({ ...filters, difficulty: e.target.value })
          }
          className="nx-input px-3.5 py-2 rounded-xl text-sm"
        >
          <option value="">All Difficulties</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>

        <input
          type="text"
          value={filters.topic}
          onChange={(e) => setFilters({ ...filters, topic: e.target.value })}
          placeholder="Filter by topic..."
          className="nx-input px-3.5 py-2 rounded-xl text-sm"
        />
      </div>

      {loading ? (
        <Loader text="Loading question bank..." />
      ) : questions.length === 0 ? (
        <EmptyState
          icon={HelpCircle}
          title="No questions found"
          description="Add multiple-choice questions to reuse across your quizzes."
        />
      ) : (
        <div className="space-y-4">
          {questions.map((q) => (
            <div
              key={q.id}
              className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] p-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30 text-xs font-semibold">
                      {q.course_title}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${diffBadge(
                        q.difficulty
                      )}`}
                    >
                      {q.difficulty}
                    </span>
                    {q.topic && (
                      <span className="px-2 py-0.5 rounded-lg bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[var(--nx-text-secondary)] text-xs">
                        {q.topic}
                      </span>
                    )}
                  </div>
                  <p className="text-base font-medium text-[var(--nx-text-primary)]">
                    {q.question_text}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-sm">
                    {(['A', 'B', 'C', 'D'] as const).map((opt) => {
                      const key = `option_${opt.toLowerCase()}` as
                        | 'option_a'
                        | 'option_b'
                        | 'option_c'
                        | 'option_d';
                      const val = q[key];
                      if (!val) return null;
                      const isCorrect = q.correct_answer === opt;
                      return (
                        <div
                          key={opt}
                          className={`px-3 py-1.5 rounded-lg border text-xs ${
                            isCorrect
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-[#10B981] font-semibold'
                              : 'border-[var(--nx-border)] bg-[var(--nx-elevated)] text-[var(--nx-text-secondary)]'
                          }`}
                        >
                          <span className="font-bold mr-1.5 text-[var(--nx-text-primary)]">{opt}.</span>
                          {val}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(q)}
                    className="p-1.5 rounded-lg text-[var(--nx-text-secondary)] hover:text-[#A78BFA] hover:bg-[#8B5CF6]/15 transition-colors"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(q)}
                    className="p-1.5 rounded-lg text-[var(--nx-text-secondary)] hover:text-[#F43F5E] hover:bg-rose-500/15 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Question' : 'Add Question'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
                Course *
              </label>
              <select
                required
                value={form.course_id}
                onChange={(e) =>
                  setForm({ ...form, course_id: e.target.value })
                }
                className="nx-input w-full px-3 py-2 rounded-xl text-sm"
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
                Topic
              </label>
              <input
                type="text"
                value={form.topic}
                onChange={(e) => setForm({ ...form, topic: e.target.value })}
                placeholder="e.g., Sorting Algorithms"
                className="nx-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
              Question *
            </label>
            <textarea
              rows={2}
              required
              value={form.question_text}
              onChange={(e) =>
                setForm({ ...form, question_text: e.target.value })
              }
              className="nx-input w-full px-3 py-2 rounded-xl text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--nx-text-secondary)] mb-1">
                Option A *
              </label>
              <input
                type="text"
                required
                value={form.option_a}
                onChange={(e) => setForm({ ...form, option_a: e.target.value })}
                className="nx-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--nx-text-secondary)] mb-1">
                Option B *
              </label>
              <input
                type="text"
                required
                value={form.option_b}
                onChange={(e) => setForm({ ...form, option_b: e.target.value })}
                className="nx-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--nx-text-secondary)] mb-1">
                Option C
              </label>
              <input
                type="text"
                value={form.option_c}
                onChange={(e) => setForm({ ...form, option_c: e.target.value })}
                className="nx-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--nx-text-secondary)] mb-1">
                Option D
              </label>
              <input
                type="text"
                value={form.option_d}
                onChange={(e) => setForm({ ...form, option_d: e.target.value })}
                className="nx-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
                Correct Answer *
              </label>
              <select
                value={form.correct_answer}
                onChange={(e) =>
                  setForm({
                    ...form,
                    correct_answer: e.target.value as QuestionOption,
                  })
                }
                className="nx-input w-full px-3 py-2 rounded-xl text-sm"
              >
                <option value="A">Option A</option>
                <option value="B">Option B</option>
                <option value="C">Option C</option>
                <option value="D">Option D</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
                Difficulty
              </label>
              <select
                value={form.difficulty}
                onChange={(e) =>
                  setForm({
                    ...form,
                    difficulty: e.target.value as QuestionDifficulty,
                  })
                }
                className="nx-input w-full px-3 py-2 rounded-xl text-sm"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
              Explanation
            </label>
            <textarea
              rows={2}
              value={form.explanation}
              onChange={(e) =>
                setForm({ ...form, explanation: e.target.value })
              }
              placeholder="Optional explanation shown when results are viewed"
              className="nx-input w-full px-3 py-2 rounded-xl text-sm"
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
                  ? 'Update Question'
                  : 'Add Question'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Question"
        message="Are you sure you want to delete this question from the question bank?"
        confirmText="Delete"
      />
    </div>
  );
}
