'use client';

import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import {
  Plus,
  ClipboardList,
  Clock,
  CheckCircle2,
  Edit2,
  Trash2,
  ListPlus,
  BarChart2,
  X,
} from 'lucide-react';
import { apiClient, extractErrorMessage } from '@/lib/api/client';
import { useAuth } from '@/contexts/AuthContext';
import { Course, Question, Quiz, QuizAttempt } from '@/types';
import Loader from '@/components/common/Loader';
import Modal from '@/components/common/Modal';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import EmptyState from '@/components/common/EmptyState';

const initialForm = {
  course_id: '',
  title: '',
  description: '',
  duration_minutes: 30,
  max_marks: 20,
  passing_marks: 10,
  start_time: '',
  end_time: '',
  is_published: false,
  show_results: true,
};

export default function TeacherQuizzesPage() {
  const { selectedCourse } = useAuth();
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseFilter, setCourseFilter] = useState(
    selectedCourse?.id ? String(selectedCourse.id) : ''
  );
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Quiz | null>(null);
  const [form, setForm] = useState(initialForm);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Quiz | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [manageQuiz, setManageQuiz] = useState<Quiz | null>(null);
  const [quizQuestions, setQuizQuestions] = useState<Question[]>([]);
  const [bankQuestions, setBankQuestions] = useState<Question[]>([]);
  const [selectedBankIds, setSelectedBankIds] = useState<number[]>([]);
  const [questionMarks, setQuestionMarks] = useState(2);

  const [resultsQuiz, setResultsQuiz] = useState<Quiz | null>(null);
  const [resultsList, setResultsList] = useState<QuizAttempt[]>([]);

  const fetchData = async () => {
    try {
      const [qRes, cRes] = await Promise.all([
        apiClient.get<Quiz[]>('/quizzes'),
        apiClient.get<Course[]>('/courses'),
      ]);
      if (qRes.success) setQuizzes(qRes.data || []);
      if (cRes.success) setCourses(cRes.data || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load quizzes'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [qRes, cRes] = await Promise.all([
          apiClient.get<Quiz[]>('/quizzes'),
          apiClient.get<Course[]>('/courses'),
        ]);
        if (active && qRes.success) setQuizzes(qRes.data || []);
        if (active && cRes.success) setCourses(cRes.data || []);
      } catch (err) {
        if (active) {
          toast.error(extractErrorMessage(err, 'Failed to load quizzes'));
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

  const openEdit = (q: Quiz) => {
    setEditing(q);
    setForm({
      course_id: String(q.course_id),
      title: q.title || '',
      description: q.description || '',
      duration_minutes: q.duration_minutes || 30,
      max_marks: q.max_marks || 20,
      passing_marks: q.passing_marks || 10,
      start_time: q.start_time
        ? new Date(q.start_time).toISOString().slice(0, 16)
        : '',
      end_time: q.end_time
        ? new Date(q.end_time).toISOString().slice(0, 16)
        : '',
      is_published: Boolean(q.is_published),
      show_results: Boolean(q.show_results),
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        course_id: parseInt(form.course_id, 10),
        duration_minutes: Number(form.duration_minutes),
        max_marks: Number(form.max_marks),
        passing_marks: Number(form.passing_marks),
        start_time: form.start_time
          ? new Date(form.start_time).toISOString()
          : null,
        end_time: form.end_time ? new Date(form.end_time).toISOString() : null,
      };
      if (editing) {
        await apiClient.put(`/quizzes/${editing.id}`, payload);
        toast.success('Quiz updated');
      } else {
        await apiClient.post('/quizzes', payload);
        toast.success('Quiz created');
      }
      setModalOpen(false);
      fetchData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save quiz'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiClient.delete(`/quizzes/${deleteTarget.id}`);
      toast.success('Quiz deleted');
      setDeleteTarget(null);
      fetchData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete quiz'));
    } finally {
      setDeleting(false);
    }
  };

  const openManageQuestions = async (quiz: Quiz) => {
    try {
      const [detailRes, bankRes] = await Promise.all([
        apiClient.get<Quiz>(`/quizzes/${quiz.id}`),
        apiClient.get<Question[]>(`/quizzes/questions/course/${quiz.course_id}`),
      ]);
      setManageQuiz(quiz);
      setQuizQuestions(detailRes.data?.questions || []);
      setBankQuestions(bankRes.data || []);
      setSelectedBankIds([]);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load quiz questions'));
    }
  };

  const handleAddQuestions = async () => {
    if (!manageQuiz || selectedBankIds.length === 0) return;
    try {
      const res = await apiClient.post<Question[]>(
        `/quizzes/${manageQuiz.id}/questions`,
        {
          question_ids: selectedBankIds,
          marks: Number(questionMarks) || 1,
        }
      );
      setQuizQuestions(res.data || []);
      setSelectedBankIds([]);
      toast.success('Questions added to quiz');
      fetchData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to add questions'));
    }
  };

  const handleRemoveQuestion = async (questionId: number) => {
    if (!manageQuiz) return;
    try {
      await apiClient.delete(`/quizzes/${manageQuiz.id}/questions/${questionId}`);
      setQuizQuestions((prev) => prev.filter((q) => q.id !== questionId));
      toast.success('Question removed');
      fetchData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to remove question'));
    }
  };

  const openResults = async (quiz: Quiz) => {
    try {
      const res = await apiClient.get<{ quiz: Quiz; results: QuizAttempt[] }>(
        `/quizzes/${quiz.id}/results`
      );
      setResultsQuiz(quiz);
      setResultsList(res.data?.results || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load quiz results'));
    }
  };

  if (loading) return <Loader text="Loading quizzes..." />;

  const attachedIds = new Set(quizQuestions.map((q) => q.id));
  const availableBank = bankQuestions.filter((q) => !attachedIds.has(q.id));
  const visibleQuizzes = courseFilter
    ? quizzes.filter((q) => String(q.course_id) === courseFilter)
    : quizzes;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--nx-text-primary)]">Quizzes</h1>
          <p className="text-sm text-[var(--nx-text-secondary)] mt-0.5">
            Create assessments, attach questions from your bank, and view student
            results
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="nx-input px-3.5 py-2.5 rounded-xl text-sm"
          >
            <option value="">All Courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.course_code} — {c.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={openCreate}
            disabled={courses.length === 0}
            className="px-4 py-2.5 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold rounded-xl flex items-center gap-2 disabled:opacity-50 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Create Quiz
          </button>
        </div>
      </div>

      {visibleQuizzes.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No quizzes yet"
          description="Create your first quiz and add questions from the Question Bank."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {visibleQuizzes.map((q) => (
            <div
              key={q.id}
              className="bg-[var(--nx-card)] rounded-2xl border border-[var(--nx-border)] hover:border-[#8B5CF6]/40 p-5 flex flex-col justify-between transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="px-2.5 py-0.5 rounded-lg bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30 text-xs font-semibold">
                        {q.course_title}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          q.is_published
                            ? 'bg-emerald-500/15 text-[#10B981] border border-emerald-500/30'
                            : 'bg-[var(--nx-elevated)] text-[var(--nx-text-secondary)] border border-[var(--nx-border)]'
                        }`}
                      >
                        {q.is_published ? 'Published' : 'Draft'}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-[var(--nx-text-primary)]">
                      {q.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(q)}
                      className="p-1.5 rounded-lg text-[var(--nx-text-secondary)] hover:text-[#A78BFA] hover:bg-[#8B5CF6]/15 transition-colors"
                      title="Edit"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(q)}
                      className="p-1.5 rounded-lg text-[var(--nx-text-secondary)] hover:text-[#F43F5E] hover:bg-rose-500/15 transition-colors"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <p className="text-sm text-[var(--nx-text-secondary)] mt-1.5 line-clamp-2">
                  {q.description || 'No description provided.'}
                </p>

                <div className="flex flex-wrap gap-4 text-xs text-[var(--nx-text-secondary)] mt-4">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#22D3EE]" /> {q.duration_minutes} mins
                  </span>
                  <span>
                    Marks: {q.max_marks} (Pass: {q.passing_marks})
                  </span>
                  <span>{q.question_count || 0} questions</span>
                  <span>{q.attempt_count || 0} attempts</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-4 mt-4 border-t border-[var(--nx-border)]">
                <button
                  type="button"
                  onClick={() => openManageQuestions(q)}
                  className="px-3 py-1.5 rounded-lg bg-[#8B5CF6]/15 text-[#A78BFA] hover:bg-[#8B5CF6]/25 border border-[#8B5CF6]/30 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <ListPlus className="w-3.5 h-3.5" />
                  Manage Questions
                </button>
                <button
                  type="button"
                  onClick={() => openResults(q)}
                  className="px-3 py-1.5 rounded-lg bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[var(--nx-text-primary)] hover:border-[#22D3EE]/40 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <BarChart2 className="w-3.5 h-3.5 text-[#22D3EE]" />
                  View Results
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Quiz' : 'Create Quiz'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {!editing && (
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
                className="nx-input w-full px-3.5 py-2.5 rounded-xl text-sm"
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
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
              Quiz Title *
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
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
              className="nx-input w-full px-3.5 py-2.5 rounded-xl text-sm"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--nx-text-secondary)] mb-1">
                Duration (m) *
              </label>
              <input
                type="number"
                min="1"
                required
                value={form.duration_minutes}
                onChange={(e) =>
                  setForm({
                    ...form,
                    duration_minutes: Number(e.target.value),
                  })
                }
                className="nx-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--nx-text-secondary)] mb-1">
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
                className="nx-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--nx-text-secondary)] mb-1">
                Pass Marks *
              </label>
              <input
                type="number"
                min="0"
                required
                value={form.passing_marks}
                onChange={(e) =>
                  setForm({ ...form, passing_marks: Number(e.target.value) })
                }
                className="nx-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--nx-text-secondary)] mb-1">
                Start Time
              </label>
              <input
                type="datetime-local"
                value={form.start_time}
                onChange={(e) =>
                  setForm({ ...form, start_time: e.target.value })
                }
                className="nx-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--nx-text-secondary)] mb-1">
                Deadline
              </label>
              <input
                type="datetime-local"
                value={form.end_time}
                onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                className="nx-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <label className="flex items-center gap-2 text-sm text-[var(--nx-text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_published}
                onChange={(e) =>
                  setForm({ ...form, is_published: e.target.checked })
                }
                className="checkbox checkbox-primary checkbox-sm"
              />
              Publish quiz (visible to enrolled students)
            </label>
            <label className="flex items-center gap-2 text-sm text-[var(--nx-text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={form.show_results}
                onChange={(e) =>
                  setForm({ ...form, show_results: e.target.checked })
                }
                className="checkbox checkbox-primary checkbox-sm"
              />
              Allow students to view detailed results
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
              {saving ? 'Saving...' : editing ? 'Update Quiz' : 'Create Quiz'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(manageQuiz)}
        onClose={() => setManageQuiz(null)}
        title={`Questions: ${manageQuiz?.title || ''}`}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-6">
          <div>
            <h4 className="text-sm font-semibold text-[var(--nx-text-primary)] mb-2">
              Current Quiz Questions ({quizQuestions.length})
            </h4>
            {quizQuestions.length === 0 ? (
              <p className="text-xs text-[var(--nx-text-secondary)] py-3">
                No questions added to this quiz yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {quizQuestions.map((qq, idx) => (
                  <div
                    key={qq.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--nx-text-primary)] truncate">
                        {idx + 1}. {qq.question_text}
                      </p>
                      <span className="text-xs text-[var(--nx-text-secondary)]">
                        Marks: {qq.marks} • Answer: {qq.correct_answer}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveQuestion(qq.id)}
                      className="p-1 text-[var(--nx-text-secondary)] hover:text-[#F43F5E] shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-[var(--nx-border)] pt-4">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-sm font-semibold text-[var(--nx-text-primary)]">
                Add from Course Question Bank
              </h4>
              <div className="flex items-center gap-2">
                <label className="text-xs text-[var(--nx-text-secondary)]">Marks/Q:</label>
                <input
                  type="number"
                  min="1"
                  value={questionMarks}
                  onChange={(e) => setQuestionMarks(Number(e.target.value))}
                  className="nx-input w-16 px-2 py-1 rounded-lg text-xs"
                />
              </div>
            </div>

            {availableBank.length === 0 ? (
              <p className="text-xs text-[var(--nx-text-secondary)] py-3">
                No unused questions available for this course. Create questions
                in the Question Bank first.
              </p>
            ) : (
              <>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {availableBank.map((bq) => {
                    const checked = selectedBankIds.includes(bq.id);
                    return (
                      <label
                        key={bq.id}
                        className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[var(--nx-elevated)] border border-[var(--nx-border)] hover:border-[#8B5CF6]/40 cursor-pointer text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedBankIds((prev) => [...prev, bq.id]);
                            } else {
                              setSelectedBankIds((prev) =>
                                prev.filter((item) => item !== bq.id)
                              );
                            }
                          }}
                          className="checkbox checkbox-primary checkbox-xs mt-1"
                        />
                        <div className="min-w-0">
                          <p className="text-[var(--nx-text-primary)] text-sm">
                            {bq.question_text}
                          </p>
                          <p className="text-xs text-[var(--nx-text-secondary)] capitalize">
                            {bq.difficulty} {bq.topic ? `• ${bq.topic}` : ''}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
                <div className="flex justify-end mt-3">
                  <button
                    type="button"
                    disabled={selectedBankIds.length === 0}
                    onClick={handleAddQuestions}
                    className="px-4 py-2 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold rounded-xl disabled:opacity-50 transition-colors"
                  >
                    Add Selected ({selectedBankIds.length})
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(resultsQuiz)}
        onClose={() => setResultsQuiz(null)}
        title={`Results: ${resultsQuiz?.title || ''}`}
        maxWidth="max-w-xl"
      >
        {resultsList.length === 0 ? (
          <p className="text-sm text-[var(--nx-text-secondary)] text-center py-6">
            No students have completed this quiz yet.
          </p>
        ) : (
          <>
            <div className="md:hidden space-y-2.5">
              {resultsList.map((r) => {
                const passed =
                  r.total_marks >= (resultsQuiz?.passing_marks || 0);
                return (
                  <div
                    key={r.id}
                    className="p-3.5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-elevated)] space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[var(--nx-text-primary)] truncate">
                          {r.student_name}
                        </p>
                        <p className="text-xs text-[var(--nx-text-secondary)] truncate">
                          {r.student_email}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium shrink-0 ${
                          passed
                            ? 'bg-emerald-500/15 text-[#10B981]'
                            : 'bg-rose-500/15 text-[#F43F5E]'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {passed ? 'Passed' : 'Failed'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-[var(--nx-text-secondary)] pt-1">
                      <span className="font-semibold text-[var(--nx-text-primary)]">
                        Score: {r.total_marks} / {resultsQuiz?.max_marks}
                      </span>
                      <span>
                        {r.completed_at
                          ? new Date(r.completed_at).toLocaleDateString()
                          : '—'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--nx-border)] text-xs font-semibold text-[var(--nx-text-secondary)] uppercase">
                  <th className="py-2.5 px-3">Student</th>
                  <th className="py-2.5 px-3">Score</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Completed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--nx-border)]">
                {resultsList.map((r) => {
                  const passed =
                    r.total_marks >= (resultsQuiz?.passing_marks || 0);
                  return (
                    <tr key={r.id}>
                      <td className="py-2.5 px-3">
                        <p className="font-medium text-[var(--nx-text-primary)]">
                          {r.student_name}
                        </p>
                        <p className="text-xs text-[var(--nx-text-secondary)]">
                          {r.student_email}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[var(--nx-text-primary)]">
                        {r.total_marks} / {resultsQuiz?.max_marks}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                            passed
                              ? 'bg-emerald-500/15 text-[#10B981]'
                              : 'bg-rose-500/15 text-[#F43F5E]'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          {passed ? 'Passed' : 'Failed'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[var(--nx-text-secondary)]">
                        {r.completed_at
                          ? new Date(r.completed_at).toLocaleString()
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Quiz"
        message={`Delete "${deleteTarget?.title}"? All student attempts will also be deleted.`}
        confirmText="Delete"
      />
    </div>
  );
}
