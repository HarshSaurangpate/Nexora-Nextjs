'use client';

import React, { useState, useRef } from 'react';
import { toast } from 'react-toastify';
import {
  FileUp,
  FileText,
  Download,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import Modal from '@/components/common/Modal';
import { apiClient, ClientApiError, extractErrorMessage } from '@/lib/api/client';
import { Course, ParsedQuestionDraft } from '@/types';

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
  onUploaded: (courseId: string) => void;
}

export default function QuestionUploadModal({
  isOpen,
  onClose,
  courses,
  defaultCourseId,
  onUploaded,
}: QuestionUploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [courseId, setCourseId] = useState(defaultCourseId);
  const [topic, setTopic] = useState('');
  const [title, setTitle] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [preview, setPreview] = useState<UploadPreviewData | null>(null);

  const effectiveCourseId = courseId || defaultCourseId || String(courses[0]?.id || '');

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
    const blob = new Blob([SAMPLE_TXT_TEMPLATE], { type: 'text/plain;charset=utf-8' });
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
    if (!selectedFile) {
      toast.error('Please select a .txt file first');
      return;
    }

    setParsing(true);
    setValidationErrors([]);
    try {
      const formData = new FormData();
      formData.append('courseId', effectiveCourseId);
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
        const list = Array.isArray(err.data.errors) && err.data.errors.length > 0
          ? err.data.errors.map((it) => it.message || it.msg || err.data!.message)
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
      toast.success('4 questions added to the course Question Bank!');
      const savedCourseId = effectiveCourseId;
      resetState();
      onUploaded(savedCourseId);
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
          : 'Insert Questions (.TXT Upload)'
      }
      maxWidth="max-w-3xl"
    >
      {!preview ? (
        <form onSubmit={handleParsePreview} className="space-y-4">
          <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-indigo-900">
              <p className="font-semibold">Standardized 4-MCQ TXT Format</p>
              <p className="text-indigo-700 mt-0.5">
                Upload a <code>.txt</code> file containing exactly 4 questions,
                options A–D, CORRECT ANSWER, and REASON.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadSample}
              className="px-3 py-1.5 rounded-lg bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-100 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto"
            >
              <Download className="w-3.5 h-3.5" />
              Sample .TXT
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Enrolled Course *
              </label>
              <select
                value={effectiveCourseId}
                onChange={(e) => setCourseId(e.target.value)}
                required
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.course_code} — {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Topic / Subject (optional)
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                maxLength={100}
                placeholder="e.g., Operating Systems, Unit 2"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Upload TXT File (4 Questions) *
            </label>
            <label
              htmlFor="qb-txt-input"
              className="flex flex-col items-center justify-center p-6 rounded-2xl border-2 border-dashed border-slate-300 hover:border-indigo-400 bg-slate-50/70 hover:bg-indigo-50/30 cursor-pointer transition-colors text-center"
            >
              <div className="w-11 h-11 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center mb-2.5">
                <FileUp className="w-5 h-5" />
              </div>
              {selectedFile ? (
                <div>
                  <p className="text-sm font-semibold text-slate-800 inline-flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-indigo-600" />
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {(selectedFile.size / 1024).toFixed(1)} KB — Click to choose
                    a different file
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-sm font-semibold text-slate-700">
                    Click to select a .txt file
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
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
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 space-y-1.5">
              <p className="text-xs font-bold text-red-800 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                TXT Validation Failed — Please fix these issue(s) and re-upload:
              </p>
              <ul className="list-disc pl-5 text-xs text-red-700 space-y-1">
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
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedFile || parsing}
              className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-60"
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
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {preview.hasDuplicates ? (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              )}
              <span>
                {preview.hasDuplicates
                  ? `Duplicate detected in Question(s) #${preview.duplicateNumbers.join(', ')}. Please re-upload unique questions.`
                  : `All 4 questions from "${preview.originalFileName}" passed validation and are ready to publish!`}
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
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Question Set Title (used for Quick Quiz mode)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              placeholder="e.g., OS & Networking Practice Set"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="space-y-3">
            {preview.questions.map((q) => (
              <div
                key={q.question_number}
                className={`p-4 rounded-xl border space-y-2.5 ${
                  q.is_duplicate
                    ? 'border-amber-300 bg-amber-50/40'
                    : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                    Question {q.question_number}
                  </span>
                  <div className="flex items-center gap-2">
                    {q.is_duplicate && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-semibold">
                        Already Exists in Course
                      </span>
                    )}
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold">
                      Answer: {q.correct_option}
                    </span>
                  </div>
                </div>

                <p className="text-sm font-semibold text-slate-900">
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
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900 font-semibold'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        <strong>{letter}.</strong> {q[key]}
                      </div>
                    );
                  })}
                </div>

                <p className="text-xs text-slate-600 bg-white px-3 py-2 rounded-lg border border-slate-200/70">
                  <strong className="text-slate-800">Reason:</strong>{' '}
                  {q.explanation}
                </p>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmSave}
              disabled={saving || preview.hasDuplicates}
              className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Confirm & Save 4 Questions'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
