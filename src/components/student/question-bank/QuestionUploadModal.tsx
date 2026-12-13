'use client';

import React, { useState, useRef, useEffect } from 'react';
import { toast } from 'react-toastify';
import {
  FileUp,
  FileText,
  Download,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  Layers,
} from 'lucide-react';
import Modal from '@/components/common/Modal';
import { apiClient, ClientApiError, extractErrorMessage } from '@/lib/api/client';
import {
  Course,
  CourseModule,
  ParsedQuestionDraft,
  QuestionBankSubjectItem,
} from '@/types';

const SAMPLE_TXT_TEMPLATE = `QUESTION 1:
What is the primary purpose of an operating system?

A. Managing hardware and software resources
B. Creating websites
C. Designing databases
D. Compiling only Java programs

CORRECT ANSWER: A

REASON:
An operating system manages computer hardware, software resources, processes, memory, and file systems.

---

QUESTION 2:
Which data structure follows the FIFO principle?

A. Stack
B. Queue
C. Tree
D. Graph

CORRECT ANSWER: B

REASON:
A queue follows First In First Out (FIFO), meaning the first inserted element is removed first.

---

QUESTION 3:
Which protocol is used for secure web communication?

A. HTTP
B. FTP
C. HTTPS
D. SMTP

CORRECT ANSWER: C

REASON:
HTTPS uses TLS encryption to secure communication between a browser and a web server.

---

QUESTION 4:
Which language runs natively in the browser?

A. Java
B. C
C. Python
D. JavaScript

CORRECT ANSWER: D

REASON:
JavaScript is the primary programming language supported natively by modern web browsers.
`;

interface UploadPreviewData {
  courseId: number;
  moduleId: number | null;
  subjectTitle: string | null;
  originalFileName: string;
  suggestedTitle: string;
  hasDuplicates: boolean;
  duplicateNumbers: number[];
  questions: ParsedQuestionDraft[];
}

interface QuestionUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  courses: Course[];
  defaultCourseId: string;
  defaultModuleId?: string;
  defaultSubjects?: QuestionBankSubjectItem[];
  onUploaded: (courseId: string, moduleId: string) => void;
}

export default function QuestionUploadModal({
  isOpen,
  onClose,
  courses,
  defaultCourseId,
  defaultModuleId = '',
  defaultSubjects = [],
  onUploaded,
}: QuestionUploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [courseId, setCourseId] = useState(defaultCourseId);
  const [moduleId, setModuleId] = useState(defaultModuleId);
  const [modalSubjects, setModalSubjects] = useState<
    Array<{ id: number; module_number: number; title: string }>
  >(defaultSubjects);
  const [loadingSubjects, setLoadingSubjects] = useState(false);

  const [topic, setTopic] = useState('');
  const [title, setTitle] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [preview, setPreview] = useState<UploadPreviewData | null>(null);

  const effectiveCourseId =
    courseId || defaultCourseId || String(courses[0]?.id || '');

  // Keep synced with modal open defaults
  useEffect(() => {
    if (!isOpen) return;
    queueMicrotask(() => {
      setCourseId(defaultCourseId);
      setModuleId(defaultModuleId);
      setModalSubjects(defaultSubjects);
    });
  }, [isOpen, defaultCourseId, defaultModuleId, defaultSubjects]);

  // Fetch syllabus subjects whenever course changes inside modal
  useEffect(() => {
    if (!isOpen || !effectiveCourseId) return;
    let active = true;
    (async () => {
      setLoadingSubjects(true);
      try {
        const res = await apiClient.get<CourseModule[]>(
          `/courses/${effectiveCourseId}/modules`
        );
        if (active && res.success) {
          const list = res.data || [];
          setModalSubjects(list);
          setModuleId((prev) => {
            if (prev && list.some((m) => String(m.id) === prev)) return prev;
            if (
              effectiveCourseId === defaultCourseId &&
              defaultModuleId &&
              list.some((m) => String(m.id) === defaultModuleId)
            ) {
              return defaultModuleId;
            }
            return list[0] ? String(list[0].id) : '';
          });
        }
      } catch {
        if (active) setModalSubjects([]);
      } finally {
        if (active) setLoadingSubjects(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isOpen, effectiveCourseId, defaultCourseId, defaultModuleId]);

  const resetState = () => {
    setSelectedFile(null);
    setTopic('');
    setTitle('');
    setValidationErrors([]);
    setPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    if (parsing || saving) return;
    resetState();
    onClose();
  };

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_TXT_TEMPLATE], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample-4-questions.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setValidationErrors([]);
    setPreview(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!file.name.toLowerCase().endsWith('.txt')) {
      setSelectedFile(null);
      setValidationErrors(['Only .txt files are accepted.']);
      return;
    }
    setSelectedFile(file);
  };

  const handleParsePreview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveCourseId) {
      toast.error('Please select an enrolled course');
      return;
    }
    if (modalSubjects.length > 0 && !moduleId) {
      toast.error('Please select a Subject from the course syllabus');
      return;
    }
    if (!selectedFile) {
      toast.error('Please select a .txt file first');
      return;
    }

    setParsing(true);
    setValidationErrors([]);
    try {
      const formData = new FormData();
      formData.append('courseId', effectiveCourseId);
      if (moduleId) formData.append('moduleId', moduleId);
      formData.append('file', selectedFile);
      formData.append('action', 'preview');
      if (topic.trim()) formData.append('topic', topic.trim());

      const res = await apiClient.post<UploadPreviewData>(
        '/question-bank/upload',
        formData
      );
      if (res.success && res.data) {
        setPreview(res.data);
        if (!title.trim()) {
          setTitle(res.data.suggestedTitle);
        }
        toast.success('4 questions parsed successfully! Review before saving.');
      }
    } catch (err) {
      if (err instanceof ClientApiError && err.data) {
        const list =
          Array.isArray(err.data.errors) && err.data.errors.length > 0
            ? err.data.errors.map(
                (it) => it.message || it.msg || err.data!.message
              )
            : [err.data.message || 'Validation failed'];
        setValidationErrors(list);
      } else {
        setValidationErrors([extractErrorMessage(err, 'Failed to parse TXT file')]);
      }
    } finally {
      setParsing(false);
    }
  };

  const handleConfirmSave = async () => {
    if (!preview) return;
    if (preview.hasDuplicates) {
      toast.error(
        `Please fix duplicate question(s) (#${preview.duplicateNumbers.join(', ')}) before saving.`
      );
      return;
    }

    setSaving(true);
    try {
      await apiClient.post('/question-bank/upload', {
        courseId: Number(effectiveCourseId),
        moduleId: moduleId ? Number(moduleId) : preview.moduleId,
        title: title.trim() || preview.suggestedTitle,
        originalFileName: preview.originalFileName,
        topic: topic.trim() || null,
        questions: preview.questions.map((q) => ({
          question_number: q.question_number,
          question_text: q.question_text,
          option_a: q.option_a,
          option_b: q.option_b,
          option_c: q.option_c,
          option_d: q.option_d,
          correct_option: q.correct_option,
          explanation: q.explanation,
          topic: q.topic || topic.trim() || null,
        })),
      });
      toast.success('4 questions added to the selected Subject Question Bank!');
      const savedCourseId = effectiveCourseId;
      const savedModuleId =
        moduleId || (preview.moduleId ? String(preview.moduleId) : '');
      resetState();
      onUploaded(savedCourseId, savedModuleId);
      onClose();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save question set'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={
        preview
          ? 'Preview 4 Parsed MCQ Questions'
          : 'Insert Subject Questions (.TXT Upload)'
      }
      maxWidth="max-w-3xl"
    >
      {!preview ? (
        <form onSubmit={handleParsePreview} className="space-y-4">
          <div className="p-4 rounded-xl bg-[#8B5CF6]/10 border border-[#8B5CF6]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-[var(--nx-text-primary)]">
              <p className="font-semibold text-[#A78BFA]">Standardized 4-MCQ TXT Format</p>
              <p className="text-[var(--nx-text-secondary)] mt-0.5">
                Select a Subject from your Module Syllabus, then upload a{' '}
                <code className="text-[#22D3EE]">.txt</code> file containing exactly 4 questions, options
                A–D, CORRECT ANSWER, and REASON.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadSample}
              className="px-3 py-1.5 rounded-lg bg-[var(--nx-elevated)] border border-[var(--nx-border)] text-[#22D3EE] hover:border-[#22D3EE]/50 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Sample .TXT
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
                Enrolled Course *
              </label>
              <select
                value={effectiveCourseId}
                onChange={(e) => {
                  setCourseId(e.target.value);
                  setModuleId('');
                }}
                required
                className="nx-input w-full px-3 py-2.5 rounded-xl text-sm"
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
                Subject (Module Syllabus){modalSubjects.length > 0 ? ' *' : ''}
              </label>
              <div className="relative">
                <Layers className="w-4 h-4 text-[#22D3EE] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={moduleId}
                  onChange={(e) => setModuleId(e.target.value)}
                  disabled={loadingSubjects}
                  required={modalSubjects.length > 0}
                  className="nx-input w-full pl-9 pr-3 py-2.5 rounded-xl text-sm disabled:opacity-60"
                >
                  {modalSubjects.length === 0 ? (
                    <option value="">
                      {loadingSubjects
                        ? 'Loading syllabus subjects...'
                        : 'General Course Question Bank'}
                    </option>
                  ) : (
                    <>
                      <option value="">-- Select Subject --</option>
                      {modalSubjects.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.module_number}. {m.title}
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1">
              Sub-Topic / Tag (optional)
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              maxLength={100}
              placeholder="Defaults to selected syllabus subject if left blank"
              className="nx-input w-full px-3.5 py-2.5 rounded-xl text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--nx-text-secondary)] mb-1.5">
              Upload TXT File (4 Questions) *
            </label>
            <label
              htmlFor="qb-txt-input"
              className="flex flex-col items-center justify-center p-6 rounded-2xl border-2 border-dashed border-[var(--nx-border)] hover:border-[#8B5CF6]/60 bg-[var(--nx-elevated)] cursor-pointer transition-colors text-center"
            >
              <div className="w-11 h-11 rounded-xl bg-[#8B5CF6]/15 text-[#A78BFA] flex items-center justify-center mb-2.5">
                <FileUp className="w-5 h-5" />
              </div>
              {selectedFile ? (
                <div>
                  <p className="text-sm font-semibold text-[var(--nx-text-primary)] inline-flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-[#A78BFA]" />
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-[var(--nx-text-secondary)] mt-0.5">
                    {(selectedFile.size / 1024).toFixed(1)} KB — Click to choose
                    a different file
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-sm font-semibold text-[var(--nx-text-primary)]">
                    Click to select a .txt file
                  </p>
                  <p className="text-xs text-[var(--nx-text-secondary)] mt-0.5">
                    Plain text (.txt), max 256 KB, exactly 4 MCQ questions
                  </p>
                </div>
              )}
              <input
                ref={fileInputRef}
                id="qb-txt-input"
                type="file"
                accept=".txt,text/plain"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>

          {validationErrors.length > 0 && (
            <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/30 space-y-1.5">
              <p className="text-xs font-bold text-[#F43F5E] flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-[#F43F5E] shrink-0" />
                TXT Validation Failed — Please fix these issue(s) and re-upload:
              </p>
              <ul className="list-disc pl-5 text-xs text-rose-300 space-y-1">
                {validationErrors.map((errText, idx) => (
                  <li key={idx}>{errText}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-sm font-medium text-[var(--nx-text-primary)] bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl hover:border-[#8B5CF6]/40 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedFile || parsing}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#8B5CF6] hover:bg-[#7C3AED] rounded-xl disabled:opacity-60 transition-colors"
            >
              {parsing ? 'Validating TXT...' : 'Validate & Preview Questions'}
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div
            className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
              preview.hasDuplicates
                ? 'bg-amber-500/15 border-amber-500/30 text-[#F59E0B]'
                : 'bg-emerald-500/15 border-emerald-500/30 text-[#10B981]'
            }`}
          >
            <div className="flex items-center gap-2">
              {preview.hasDuplicates ? (
                <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
              )}
              <span>
                {preview.hasDuplicates
                  ? `Duplicate detected in Question(s) #${preview.duplicateNumbers.join(', ')}. Please re-upload unique questions.`
                  : `All 4 questions from "${preview.originalFileName}" passed validation${
                      preview.subjectTitle ? ` for "${preview.subjectTitle}"` : ''
                    }!`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setPreview(null);
                setValidationErrors([]);
              }}
              className="font-semibold underline"
            >
              Re-upload File
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--nx-text-secondary)] mb-1">
              Question Set Title (used for Quick Quiz mode)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              placeholder="e.g., OS & Networking Practice Set"
              className="nx-input w-full px-3.5 py-2 rounded-xl text-sm"
            />
          </div>

          <div className="space-y-3">
            {preview.questions.map((q) => (
              <div
                key={q.question_number}
                className={`p-4 rounded-xl border space-y-2.5 ${
                  q.is_duplicate
                    ? 'border-amber-500/40 bg-amber-500/10'
                    : 'border-[var(--nx-border)] bg-[var(--nx-elevated)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#A78BFA]">
                    Question {q.question_number}
                  </span>
                  <div className="flex items-center gap-2">
                    {q.is_duplicate && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-[#F59E0B] text-[11px] font-semibold">
                        Already Exists in Course
                      </span>
                    )}
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-[#10B981] border border-emerald-500/30 text-xs font-semibold">
                      Answer: {q.correct_option}
                    </span>
                  </div>
                </div>

                <p className="text-sm font-semibold text-[var(--nx-text-primary)]">
                  {q.question_text}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  {(['A', 'B', 'C', 'D'] as const).map((letter) => {
                    const key = `option_${letter.toLowerCase()}` as
                      | 'option_a'
                      | 'option_b'
                      | 'option_c'
                      | 'option_d';
                    const isCorrect = q.correct_option === letter;
                    return (
                      <div
                        key={letter}
                        className={`px-2.5 py-1.5 rounded-lg border ${
                          isCorrect
                            ? 'bg-emerald-500/15 border-emerald-500/30 text-[#10B981] font-semibold'
                            : 'bg-[var(--nx-card)] border-[var(--nx-border)] text-[var(--nx-text-secondary)]'
                        }`}
                      >
                        <strong className="text-[var(--nx-text-primary)]">{letter}.</strong> {q[key]}
                      </div>
                    );
                  })}
                </div>

                <p className="text-xs text-[var(--nx-text-secondary)] bg-[var(--nx-card)] px-3 py-2 rounded-lg border border-[var(--nx-border)]">
                  <strong className="text-[var(--nx-text-primary)]">Reason:</strong>{' '}
                  {q.explanation}
                </p>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-[var(--nx-border)]">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-sm font-medium text-[var(--nx-text-primary)] bg-[var(--nx-elevated)] border border-[var(--nx-border)] rounded-xl hover:border-[#8B5CF6]/40 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmSave}
              disabled={saving || preview.hasDuplicates}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#8B5CF6] hover:bg-[#7C3AED] rounded-xl disabled:opacity-60 transition-colors"
            >
              {saving ? 'Saving...' : 'Confirm & Save 4 Questions'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
