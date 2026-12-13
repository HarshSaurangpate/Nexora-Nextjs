export type UserRole = 'teacher' | 'student' | 'admin';

export type AccountStatus = 'PENDING' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED';

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  avatar_url: string | null;
  is_email_verified: boolean | number;
  account_status?: AccountStatus;
  token_version?: number;
  created_by?: number | null;
  approved_by?: number | null;
  approved_at?: string | null;
  status_reason?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface UserWithPassword extends User {
  password: string;
}

export interface JwtUserPayload {
  id: number;
  email: string;
  role: UserRole;
  token_version?: number;
  iat?: number;
  exp?: number;
}

export interface Course {
  id: number;
  title: string;
  description: string | null;
  course_code: string;
  category: string | null;
  thumbnail_url: string | null;
  teacher_id: number;
  teacher_name?: string;
  teacher_email?: string;
  student_count?: number;
  module_count?: number;
  is_enrolled?: number | boolean;
  enrolled_at?: string;
  enrolled_students?: EnrolledStudent[];
  created_at?: string;
  updated_at?: string;
}

export interface EnrolledStudent {
  id: number;
  full_name: string;
  email: string;
  avatar_url: string | null;
  enrolled_at: string;
}

export interface CourseModule {
  id: number;
  course_id: number;
  module_number: number;
  title: string;
  duration_hours: string | null;
  syllabus_content: string;
  created_at?: string;
  updated_at?: string;
}

export type AssignmentStatus = 'draft' | 'published' | 'closed' | 'archived';

export type SubmissionStatus =
  | 'submitted'
  | 'under_evaluation'
  | 'evaluated'
  | 'incomplete'
  | 'needs_resubmission';

export type EvaluationStatus = 'evaluated' | 'incomplete' | 'needs_resubmission';

export interface SubjectAssignmentSummary {
  id: number;
  course_id: number;
  course_title: string;
  course_code: string | null;
  module_number: number;
  title: string;
  duration_hours: string | null;
  syllabus_content: string;
  total_assignments: number;
  published_assignments: number;
  closed_assignments: number;
  draft_assignments: number;
  total_submissions: number;
  pending_evaluations: number;
  evaluated_count: number;
  total_students: number;
}

export interface AssignmentAttachment {
  id: number;
  assignment_id: number;
  file_url: string;
  original_filename: string;
  mime_type: string | null;
  file_size: number | null;
  uploaded_by: number | null;
  created_at?: string;
}

export interface SubmissionVersion {
  id: number;
  submission_id: number;
  version_number: number;
  file_url: string | null;
  original_filename: string | null;
  mime_type: string | null;
  file_size: number | null;
  submission_text: string | null;
  is_late: boolean | number;
  submitted_at: string;
}

export interface SubmissionEvaluationRecord {
  id: number;
  submission_id: number;
  version_number: number;
  evaluator_id: number | null;
  evaluator_name?: string | null;
  marks: number | null;
  max_marks: number;
  status: EvaluationStatus;
  feedback: string | null;
  incomplete_reason: string | null;
  evaluated_at: string;
}

export interface Assignment {
  id: number;
  course_id: number;
  module_id?: number | null;
  module_number?: number | null;
  module_title?: string | null;
  subject_name?: string | null;
  course_title?: string;
  course_code?: string | null;
  teacher_id?: number;
  created_by?: number | null;
  teacher_name?: string | null;
  title: string;
  description: string | null;
  instructions: string | null;
  attachment_url: string | null;
  attachments?: AssignmentAttachment[];
  due_date: string | null;
  max_marks: number;
  allowed_file_types?: string[] | null;
  max_file_size_mb?: number;
  allow_late_submission: boolean | number;
  allow_resubmission?: boolean | number;
  status?: AssignmentStatus;
  published_at?: string | null;
  submission_count?: number;
  pending_count?: number;
  evaluated_count?: number;
  incomplete_count?: number;
  total_students?: number;
  submission_id?: number | null;
  submission_status?: SubmissionStatus | null;
  marks?: number | null;
  feedback?: string | null;
  incomplete_reason?: string | null;
  is_late?: boolean | number;
  allow_resubmit?: boolean | number;
  current_version?: number | null;
  submitted_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface AssignmentSubmission {
  id: number;
  assignment_id: number;
  student_id: number;
  file_url: string | null;
  original_filename?: string | null;
  mime_type?: string | null;
  file_size?: number | null;
  submission_text: string | null;
  submitted_at: string;
  marks: number | null;
  feedback: string | null;
  incomplete_reason?: string | null;
  evaluated_at: string | null;
  evaluated_by?: number | null;
  evaluator_name?: string | null;
  status: SubmissionStatus;
  current_version?: number;
  is_late?: boolean | number;
  allow_resubmit?: boolean | number;
  student_name?: string;
  student_email?: string;
  assignment_title?: string;
  max_marks?: number;
  due_date?: string | null;
  course_id?: number;
  course_title?: string;
  course_code?: string | null;
  module_id?: number | null;
  subject_name?: string | null;
  teacher_id?: number;
  versions?: SubmissionVersion[];
  evaluation_history?: SubmissionEvaluationRecord[];
}

export type QuestionOption = 'A' | 'B' | 'C' | 'D';
export type QuestionDifficulty = 'easy' | 'medium' | 'hard';

export interface Question {
  id: number;
  course_id: number;
  course_title?: string;
  teacher_id?: number;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string | null;
  option_d: string | null;
  correct_answer?: QuestionOption;
  difficulty: QuestionDifficulty;
  topic: string | null;
  explanation?: string | null;
  marks?: number;
  question_order?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface Quiz {
  id: number;
  course_id: number;
  course_title?: string;
  teacher_id?: number;
  title: string;
  description: string | null;
  duration_minutes: number;
  max_marks: number;
  passing_marks: number;
  start_time: string | null;
  end_time: string | null;
  is_published: boolean | number;
  show_results: boolean | number;
  question_count?: number;
  attempt_count?: number;
  attempt_id?: number | null;
  is_completed?: boolean | number | null;
  obtained_marks?: number | null;
  completed_at?: string | null;
  questions?: Question[];
  created_at?: string;
  updated_at?: string;
}

export interface QuizAttempt {
  id: number;
  quiz_id: number;
  student_id: number;
  started_at: string;
  completed_at: string | null;
  total_marks: number;
  is_completed: boolean | number;
  student_name?: string;
  student_email?: string;
}

export interface QuizAnswer {
  id: number;
  attempt_id: number;
  question_id: number;
  selected_answer: QuestionOption | null;
  is_correct: boolean | number;
  question_text?: string;
  option_a?: string;
  option_b?: string;
  option_c?: string | null;
  option_d?: string | null;
  correct_answer?: QuestionOption;
  explanation?: string | null;
  marks?: number;
}

export type AttendanceStatus = 'present' | 'absent' | 'late';

export interface AttendanceRecord {
  id: number;
  course_id: number;
  student_id: number;
  date: string;
  status: AttendanceStatus;
  marked_by: number | null;
  student_name?: string;
  student_email?: string;
  course_title?: string;
  course_code?: string;
  teacher_id?: number;
  created_at?: string;
  updated_at?: string;
}

export interface StudentAttendanceStat {
  course_id: number;
  course_title: string;
  course_code: string;
  total: number;
  present: number;
  absent: number;
  late: number;
  percentage: number;
}

export interface CourseAttendanceReportRow {
  student_id: number;
  full_name: string;
  email: string;
  total: number;
  present: number;
  absent: number;
  late: number;
  percentage: number;
}

export type MaterialType = 'pdf' | 'document' | 'video' | 'link' | 'other';

export interface StudyMaterial {
  id: number;
  course_id: number;
  course_title?: string;
  teacher_id?: number;
  title: string;
  description: string | null;
  file_url: string | null;
  external_link: string | null;
  material_type: MaterialType;
  topic: string | null;
  uploaded_by: number;
  uploaded_by_name?: string;
  created_at?: string;
  updated_at?: string;
}

export interface AIConversation {
  id: number;
  user_id: number;
  title: string;
  message_count?: number;
  messages?: AIMessage[];
  created_at?: string;
  updated_at?: string;
}

export interface AIMessage {
  id: number | string;
  conversation_id: number;
  role: 'user' | 'assistant';
  content: string;
  created_at?: string;
}

export interface NotificationItem {
  id: number;
  user_id: number;
  title: string;
  message: string | null;
  type: string | null;
  is_read: boolean | number;
  reference_id: number | null;
  reference_type: string | null;
  created_at: string;
}

export type OtpPurpose = 'register' | 'update_password' | 'forgot_password';

export interface EmailOtpRecord {
  id: number;
  email: string;
  purpose: OtpPurpose;
  otp_hash: string;
  verification_token: string | null;
  attempts: number;
  expires_at: Date | string;
  verified_at: Date | string | null;
  used_at: Date | string | null;
  created_at?: Date | string;
}

export type QbQuizMode = 'practice' | 'quick' | 'random';

export interface QuestionBankSubjectItem {
  id: number;
  course_id: number;
  module_number: number;
  title: string;
  duration_hours: string | null;
  question_count: number;
}

export interface QuestionSetItem {
  id: number;
  course_id: number;
  module_id?: number | null;
  subject_title?: string | null;
  uploaded_by: number;
  uploader_name?: string;
  title: string;
  original_file_name: string;
  question_count: number;
  status: 'pending' | 'approved' | 'rejected';
  attempt_count?: number;
  created_at: string;
  updated_at?: string;
}

export interface QuestionBankItem {
  id: number;
  question_set_id: number;
  course_id: number;
  module_id?: number | null;
  subject_title?: string | null;
  course_title?: string;
  course_code?: string;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  topic: string | null;
  created_by: number;
  uploader_name?: string;
  status: 'approved' | 'rejected';
  attempt_count?: number;
  created_at: string;
}

export interface ParsedQuestionDraft {
  question_number: number;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: QuestionOption;
  explanation: string;
  topic?: string | null;
  is_duplicate?: boolean;
}

export interface QuestionBankStats {
  total_questions: number;
  total_contributors: number;
  total_quizzes_available: number;
  my_questions: number;
}

export interface QbQuizQuestionItem {
  id: number;
  question_set_id: number;
  course_id: number;
  module_id?: number | null;
  subject_title?: string | null;
  question_order: number;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  topic: string | null;
  uploader_name?: string;
}

export interface QbQuizAttemptSummary {
  id: number;
  student_id: number;
  course_id: number;
  module_id?: number | null;
  subject_title?: string | null;
  course_title?: string;
  course_code?: string;
  question_set_id: number | null;
  set_title?: string | null;
  quiz_mode: QbQuizMode;
  total_questions: number;
  correct_answers: number;
  incorrect_answers: number;
  unanswered_questions: number;
  score: number;
  percentage: number;
  time_taken: number;
  status: 'in_progress' | 'completed';
  started_at: string;
  submitted_at: string | null;
}

export interface QbQuizAnswerReviewItem {
  id: number;
  question_id: number;
  question_order: number;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  selected_option: QuestionOption | null;
  correct_option: QuestionOption;
  is_correct: boolean | number;
  explanation: string;
  topic: string | null;
}

export * from './chat';

// ============================================================================
// Teacher Portal — Student Management & Complete Student Profile Types
// ============================================================================

export interface TeacherStudentCourseBadge {
  course_id: number;
  course_code: string;
  title: string;
  category: string | null;
  enrolled_at: string;
}

export interface TeacherStudentDirectoryItem {
  id: number;
  full_name: string;
  email: string;
  avatar_url: string | null;
  is_email_verified: boolean;
  registration_date: string;
  enrolled_courses: TeacherStudentCourseBadge[];
  enrolled_course_count: number;
  first_enrolled_at: string | null;
  latest_enrolled_at: string | null;
  submitted_assignments: number;
  total_assignments: number;
  completed_quizzes: number;
  attendance_percentage: number | null;
}

export interface TeacherStudentDashboardStats {
  total_students: number;
  active_students: number;
  total_assigned_courses: number;
  total_enrollments: number;
}

export interface StudentCourseProgressItem {
  course_id: number;
  course_code: string;
  title: string;
  category: string | null;
  enrolled_at: string;
  total_modules: number;
  total_assignments: number;
  submitted_assignments: number;
  evaluated_assignments: number;
  pending_assignments: number;
  completion_percentage: number;
  total_quizzes: number;
  completed_quizzes: number;
  avg_quiz_percentage: number | null;
  attendance_total: number;
  attendance_present: number;
  attendance_late: number;
  attendance_absent: number;
  attendance_percentage: number | null;
}

export interface StudentAcademicSummary {
  total_assignments: number;
  submitted_assignments: number;
  pending_assignments: number;
  evaluated_assignments: number;
  incomplete_assignments: number;
  submission_rate: number | null;
  avg_assignment_percentage: number | null;
  total_quizzes: number;
  completed_quizzes: number;
  avg_quiz_percentage: number | null;
  qb_completed_quizzes: number;
  qb_avg_percentage: number | null;
  attendance_total: number;
  attendance_present: number;
  attendance_late: number;
  attendance_absent: number;
  attendance_percentage: number | null;
  course_progress_percentage: number;
}

export interface StudentCompleteProfile {
  personal: {
    id: number;
    full_name: string;
    email: string;
    avatar_url: string | null;
    role: 'student';
  };
  registration: {
    registered_at: string;
    updated_at: string | null;
    is_email_verified: boolean;
    account_status: 'Active' | 'Pending Verification';
    registration_method: string;
  };
  courses: StudentCourseProgressItem[];
  academic_summary: StudentAcademicSummary;
}

export interface StudentAssignmentPerformanceItem {
  assignment_id: number;
  course_id: number;
  course_code: string;
  course_title: string;
  subject_name: string | null;
  title: string;
  due_date: string | null;
  max_marks: number;
  submission_id: number | null;
  submission_status: SubmissionStatus | 'not_submitted';
  submitted_at: string | null;
  marks: number | null;
  feedback: string | null;
  incomplete_reason: string | null;
  is_late: boolean;
  current_version: number | null;
}

export interface StudentQuizPerformanceItem {
  source: 'quiz' | 'question_bank';
  attempt_id: number;
  course_id: number;
  course_code: string;
  course_title: string;
  subject_name: string | null;
  title: string;
  attempted_at: string;
  completed_at: string | null;
  obtained_score: number;
  max_score: number;
  percentage: number;
  is_completed: boolean;
  quiz_mode: string | null;
}

export interface StudentAttendanceSummaryByCourse {
  course_id: number;
  course_code: string;
  course_title: string;
  total_classes: number;
  present: number;
  absent: number;
  late: number;
  attendance_percentage: number | null;
}

export interface StudentAttendanceDetailRecord {
  id: number;
  course_id: number;
  course_code: string;
  course_title: string;
  date: string;
  status: AttendanceStatus;
  marked_by_name: string | null;
}

export interface TeacherApprovalLogItem {
  id: number;
  teacher_id: number;
  action:
    | 'CREATED'
    | 'INVITED'
    | 'APPROVED'
    | 'REJECTED'
    | 'ACTIVATED'
    | 'SUSPENDED'
    | 'COURSES_UPDATED';
  actor_id: number | null;
  actor_name: string | null;
  reason: string | null;
  details: string | null;
  created_at: string;
}

export interface AdminTeacherItem {
  id: number;
  full_name: string;
  email: string;
  role: 'teacher';
  account_status: AccountStatus;
  is_email_verified: boolean;
  created_by: number | null;
  created_by_name: string | null;
  approved_by: number | null;
  approved_by_name: string | null;
  approved_at: string | null;
  status_reason: string | null;
  created_at: string;
  assigned_courses: Array<{
    course_id: number;
    course_code: string;
    title: string;
  }>;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
  errors?: Array<{ field?: string; msg?: string; message?: string }>;
}
