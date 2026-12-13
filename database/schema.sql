-- ============================================================================
-- EduSphere AI Learning Management System - Database Schema
-- ============================================================================
-- This schema defines all 15 tables required for the EduSphere LMS platform.
-- Run this file to create/reset the entire database structure.
-- ============================================================================

CREATE DATABASE IF NOT EXISTS edusphere;
USE edusphere;

-- Disable foreign key checks to allow dropping tables in any order
SET FOREIGN_KEY_CHECKS = 0;

-- ============================================================================
-- Drop existing tables (reverse dependency order)
-- ============================================================================
DROP TABLE IF EXISTS chat_moderation_logs;
DROP TABLE IF EXISTS chat_message_reads;
DROP TABLE IF EXISTS chat_blocked_users;
DROP TABLE IF EXISTS chat_message_reports;
DROP TABLE IF EXISTS chat_message_reactions;
DROP TABLE IF EXISTS chat_messages;
DROP TABLE IF EXISTS chat_rooms;
DROP TABLE IF EXISTS qb_quiz_attempt_answers;
DROP TABLE IF EXISTS qb_quiz_attempts;
DROP TABLE IF EXISTS question_bank_questions;
DROP TABLE IF EXISTS question_sets;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS email_otps;
DROP TABLE IF EXISTS course_modules;
DROP TABLE IF EXISTS ai_messages;
DROP TABLE IF EXISTS ai_conversations;
DROP TABLE IF EXISTS study_materials;
DROP TABLE IF EXISTS attendance;
DROP TABLE IF EXISTS quiz_answers;
DROP TABLE IF EXISTS quiz_attempts;
DROP TABLE IF EXISTS quiz_questions;
DROP TABLE IF EXISTS questions;
DROP TABLE IF EXISTS quizzes;
DROP TABLE IF EXISTS teacher_approval_logs;
DROP TABLE IF EXISTS assignment_evaluation_history;
DROP TABLE IF EXISTS assignment_submission_versions;
DROP TABLE IF EXISTS assignment_attachments;
DROP TABLE IF EXISTS assignment_submissions;
DROP TABLE IF EXISTS assignments;
DROP TABLE IF EXISTS course_teachers;
DROP TABLE IF EXISTS course_enrollments;
DROP TABLE IF EXISTS courses;
DROP TABLE IF EXISTS users;

-- ============================================================================
-- 1. users
-- Core user table storing teachers and students with authentication data.
-- ============================================================================
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL,
    password VARCHAR(255) NOT NULL,
    role ENUM('teacher', 'student', 'admin') NOT NULL DEFAULT 'student',
    avatar_url VARCHAR(500) DEFAULT NULL,
    is_email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    account_status ENUM('PENDING', 'ACTIVE', 'REJECTED', 'SUSPENDED') NOT NULL DEFAULT 'ACTIVE',
    token_version INT NOT NULL DEFAULT 1,
    created_by INT DEFAULT NULL,
    approved_by INT DEFAULT NULL,
    approved_at DATETIME DEFAULT NULL,
    status_reason VARCHAR(500) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE INDEX idx_users_email (email),
    INDEX idx_users_role_name (role, full_name),
    INDEX idx_users_role_status (role, account_status),

    CONSTRAINT fk_users_created_by
        FOREIGN KEY (created_by) REFERENCES users (id)
        ON DELETE SET NULL,
    CONSTRAINT fk_users_approved_by
        FOREIGN KEY (approved_by) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 2. courses
-- Courses created by teachers. Each course has a unique code for enrollment.
-- ============================================================================
CREATE TABLE courses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    description TEXT DEFAULT NULL,
    course_code VARCHAR(20) NOT NULL,
    category VARCHAR(100) DEFAULT NULL,
    thumbnail_url VARCHAR(500) DEFAULT NULL,
    teacher_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE INDEX idx_courses_code (course_code),
    INDEX idx_courses_teacher (teacher_id),
    INDEX idx_courses_category (category),

    CONSTRAINT fk_courses_teacher
        FOREIGN KEY (teacher_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 3. course_enrollments
-- Junction table linking students to courses they are enrolled in.
-- ============================================================================
CREATE TABLE course_enrollments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    student_id INT NOT NULL,
    enrolled_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE INDEX idx_enrollment_unique (course_id, student_id),
    INDEX idx_enrollments_student (student_id),

    CONSTRAINT fk_enrollments_course
        FOREIGN KEY (course_id) REFERENCES courses (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_enrollments_student
        FOREIGN KEY (student_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 3b. course_teachers
-- Junction table mapping authorized instructors to assigned official courses.
-- Supports co-teaching alongside primary courses.teacher_id ownership.
-- ============================================================================
CREATE TABLE course_teachers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    teacher_id INT NOT NULL,
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE INDEX idx_course_teacher_unique (course_id, teacher_id),
    INDEX idx_course_teachers_teacher (teacher_id),

    CONSTRAINT fk_course_teachers_course
        FOREIGN KEY (course_id) REFERENCES courses (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_course_teachers_teacher
        FOREIGN KEY (teacher_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 4. assignments
-- Assignments created by teachers within a course, with due dates and marks.
-- ============================================================================
CREATE TABLE assignments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    module_id INT DEFAULT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT DEFAULT NULL,
    instructions TEXT DEFAULT NULL,
    attachment_url VARCHAR(500) DEFAULT NULL,
    created_by INT DEFAULT NULL,
    due_date DATETIME DEFAULT NULL,
    max_marks INT DEFAULT 100,
    allowed_file_types JSON DEFAULT NULL,
    max_file_size_mb INT NOT NULL DEFAULT 10,
    allow_late_submission BOOLEAN DEFAULT FALSE,
    allow_resubmission BOOLEAN NOT NULL DEFAULT TRUE,
    status ENUM('draft', 'published', 'closed', 'archived') NOT NULL DEFAULT 'published',
    published_at DATETIME DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_assignments_course (course_id),
    INDEX idx_assignments_module (module_id),
    INDEX idx_assignments_status (status),
    INDEX idx_assignments_created_by (created_by),
    INDEX idx_assignments_due_date (due_date),

    CONSTRAINT fk_assignments_course
        FOREIGN KEY (course_id) REFERENCES courses (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_assignments_module
        FOREIGN KEY (module_id) REFERENCES course_modules (id)
        ON DELETE SET NULL,
    CONSTRAINT fk_assignments_created_by
        FOREIGN KEY (created_by) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 5. assignment_submissions
-- Student submissions for assignments, including grades and feedback.
-- ============================================================================
CREATE TABLE assignment_submissions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    assignment_id INT NOT NULL,
    student_id INT NOT NULL,
    file_url VARCHAR(500) DEFAULT NULL,
    original_filename VARCHAR(255) DEFAULT NULL,
    mime_type VARCHAR(150) DEFAULT NULL,
    file_size INT DEFAULT NULL,
    submission_text TEXT DEFAULT NULL,
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    marks INT DEFAULT NULL,
    feedback TEXT DEFAULT NULL,
    incomplete_reason TEXT DEFAULT NULL,
    evaluated_at DATETIME DEFAULT NULL,
    evaluated_by INT DEFAULT NULL,
    status ENUM('submitted', 'under_evaluation', 'evaluated', 'incomplete', 'needs_resubmission') NOT NULL DEFAULT 'submitted',
    current_version INT NOT NULL DEFAULT 1,
    is_late BOOLEAN NOT NULL DEFAULT FALSE,
    allow_resubmit BOOLEAN NOT NULL DEFAULT FALSE,

    UNIQUE INDEX idx_submission_unique (assignment_id, student_id),
    INDEX idx_submissions_student (student_id),
    INDEX idx_submissions_status (status),
    INDEX idx_submissions_evaluated_by (evaluated_by),

    CONSTRAINT fk_submissions_assignment
        FOREIGN KEY (assignment_id) REFERENCES assignments (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_submissions_student
        FOREIGN KEY (student_id) REFERENCES users (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_submissions_evaluator
        FOREIGN KEY (evaluated_by) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 6. quizzes
-- Quizzes created by teachers with configurable duration, marks, and timing.
-- ============================================================================
CREATE TABLE quizzes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT DEFAULT NULL,
    duration_minutes INT NOT NULL DEFAULT 30,
    max_marks INT NOT NULL,
    passing_marks INT NOT NULL,
    start_time DATETIME DEFAULT NULL,
    end_time DATETIME DEFAULT NULL,
    is_published BOOLEAN DEFAULT FALSE,
    show_results BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_quizzes_course (course_id),
    INDEX idx_quizzes_published (is_published),
    INDEX idx_quizzes_timing (start_time, end_time),

    CONSTRAINT fk_quizzes_course
        FOREIGN KEY (course_id) REFERENCES courses (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 7. questions
-- Question bank tied to courses, supporting MCQ with 2-4 options.
-- ============================================================================
CREATE TABLE questions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    question_text TEXT NOT NULL,
    option_a VARCHAR(500) NOT NULL,
    option_b VARCHAR(500) NOT NULL,
    option_c VARCHAR(500) DEFAULT NULL,
    option_d VARCHAR(500) DEFAULT NULL,
    correct_answer ENUM('A', 'B', 'C', 'D') NOT NULL,
    difficulty ENUM('easy', 'medium', 'hard') DEFAULT 'medium',
    topic VARCHAR(100) DEFAULT NULL,
    explanation TEXT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_questions_course (course_id),
    INDEX idx_questions_difficulty (difficulty),
    INDEX idx_questions_topic (topic),

    CONSTRAINT fk_questions_course
        FOREIGN KEY (course_id) REFERENCES courses (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 8. quiz_questions
-- Junction table linking quizzes to their questions with ordering and marks.
-- ============================================================================
CREATE TABLE quiz_questions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    quiz_id INT NOT NULL,
    question_id INT NOT NULL,
    marks INT DEFAULT 1,
    question_order INT DEFAULT NULL,

    UNIQUE INDEX idx_quiz_question_unique (quiz_id, question_id),
    INDEX idx_quiz_questions_question (question_id),

    CONSTRAINT fk_quiz_questions_quiz
        FOREIGN KEY (quiz_id) REFERENCES quizzes (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_quiz_questions_question
        FOREIGN KEY (question_id) REFERENCES questions (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 9. quiz_attempts
-- Tracks each student's attempt at a quiz (one attempt per student per quiz).
-- ============================================================================
CREATE TABLE quiz_attempts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    quiz_id INT NOT NULL,
    student_id INT NOT NULL,
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at DATETIME DEFAULT NULL,
    total_marks INT DEFAULT 0,
    is_completed BOOLEAN DEFAULT FALSE,

    UNIQUE INDEX idx_attempt_unique (quiz_id, student_id),
    INDEX idx_attempts_student (student_id),
    INDEX idx_attempts_completed (is_completed),

    CONSTRAINT fk_attempts_quiz
        FOREIGN KEY (quiz_id) REFERENCES quizzes (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_attempts_student
        FOREIGN KEY (student_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 10. quiz_answers
-- Individual answers submitted by students during a quiz attempt.
-- ============================================================================
CREATE TABLE quiz_answers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    attempt_id INT NOT NULL,
    question_id INT NOT NULL,
    selected_answer ENUM('A', 'B', 'C', 'D') DEFAULT NULL,
    is_correct BOOLEAN DEFAULT FALSE,

    UNIQUE INDEX idx_answer_unique (attempt_id, question_id),
    INDEX idx_answers_question (question_id),

    CONSTRAINT fk_answers_attempt
        FOREIGN KEY (attempt_id) REFERENCES quiz_attempts (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_answers_question
        FOREIGN KEY (question_id) REFERENCES questions (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 11. attendance
-- Daily attendance records per student per course, marked by a teacher.
-- ============================================================================
CREATE TABLE attendance (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    student_id INT NOT NULL,
    date DATE NOT NULL,
    status ENUM('present', 'absent', 'late') NOT NULL,
    marked_by INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE INDEX idx_attendance_unique (course_id, student_id, date),
    INDEX idx_attendance_student (student_id),
    INDEX idx_attendance_date (date),
    INDEX idx_attendance_marked_by (marked_by),

    CONSTRAINT fk_attendance_course
        FOREIGN KEY (course_id) REFERENCES courses (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_attendance_student
        FOREIGN KEY (student_id) REFERENCES users (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_attendance_marked_by
        FOREIGN KEY (marked_by) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 12. study_materials
-- Learning resources uploaded by teachers (PDFs, videos, links, etc.).
-- ============================================================================
CREATE TABLE study_materials (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT DEFAULT NULL,
    file_url VARCHAR(500) DEFAULT NULL,
    external_link VARCHAR(500) DEFAULT NULL,
    material_type ENUM('pdf', 'document', 'video', 'link', 'other') DEFAULT 'other',
    topic VARCHAR(100) DEFAULT NULL,
    uploaded_by INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_materials_course (course_id),
    INDEX idx_materials_type (material_type),
    INDEX idx_materials_topic (topic),
    INDEX idx_materials_uploaded_by (uploaded_by),

    CONSTRAINT fk_materials_course
        FOREIGN KEY (course_id) REFERENCES courses (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_materials_uploaded_by
        FOREIGN KEY (uploaded_by) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 13. ai_conversations
-- Chat conversation threads between a user and the AI assistant.
-- ============================================================================
CREATE TABLE ai_conversations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(200) DEFAULT 'New Conversation',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_conversations_user (user_id),

    CONSTRAINT fk_conversations_user
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 14. ai_messages
-- Individual messages within an AI conversation (user prompts & AI replies).
-- ============================================================================
CREATE TABLE ai_messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    conversation_id INT NOT NULL,
    role ENUM('user', 'assistant') NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_messages_conversation (conversation_id),

    CONSTRAINT fk_messages_conversation
        FOREIGN KEY (conversation_id) REFERENCES ai_conversations (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 15. notifications
-- User notifications for assignments, quizzes, grades, and system events.
-- ============================================================================
CREATE TABLE notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    message TEXT DEFAULT NULL,
    type VARCHAR(50) DEFAULT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    reference_id INT DEFAULT NULL,
    reference_type VARCHAR(50) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_notifications_user (user_id),
    INDEX idx_notifications_read (is_read),
    INDEX idx_notifications_type (type),
    INDEX idx_notifications_reference (reference_type, reference_id),

    CONSTRAINT fk_notifications_user
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 16. email_otps
-- Stores hashed one-time passcodes for email verification & password flows.
-- ============================================================================
CREATE TABLE email_otps (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(150) NOT NULL,
    purpose ENUM('register', 'update_password', 'forgot_password') NOT NULL,
    otp_hash VARCHAR(255) NOT NULL,
    verification_token VARCHAR(255) DEFAULT NULL,
    attempts INT NOT NULL DEFAULT 0,
    expires_at DATETIME NOT NULL,
    verified_at DATETIME DEFAULT NULL,
    used_at DATETIME DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_email_otps_lookup (email, purpose),
    INDEX idx_email_otps_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 17. course_modules
-- Stores structured modules and syllabus content for each course.
-- ============================================================================
CREATE TABLE course_modules (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    module_number INT NOT NULL DEFAULT 1,
    title VARCHAR(200) NOT NULL,
    duration_hours VARCHAR(100) DEFAULT NULL,
    syllabus_content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_modules_course (course_id, module_number),

    CONSTRAINT fk_modules_course
        FOREIGN KEY (course_id) REFERENCES courses (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 18. question_sets
-- Uploaded collaborative 4-MCQ TXT question sets by students per course.
-- ============================================================================
CREATE TABLE question_sets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    module_id INT DEFAULT NULL,
    uploaded_by INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    original_file_name VARCHAR(255) NOT NULL,
    question_count INT NOT NULL DEFAULT 4,
    status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'approved',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_qsets_course (course_id),
    INDEX idx_qsets_module (module_id),
    INDEX idx_qsets_uploader (uploaded_by),
    INDEX idx_qsets_status (status),

    CONSTRAINT fk_qsets_course
        FOREIGN KEY (course_id) REFERENCES courses (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_qsets_module
        FOREIGN KEY (module_id) REFERENCES course_modules (id)
        ON DELETE SET NULL,
    CONSTRAINT fk_qsets_uploader
        FOREIGN KEY (uploaded_by) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 19. question_bank_questions
-- Individual approved MCQs in the collaborative course Question Bank.
-- ============================================================================
CREATE TABLE question_bank_questions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    question_set_id INT NOT NULL,
    course_id INT NOT NULL,
    module_id INT DEFAULT NULL,
    question_text TEXT NOT NULL,
    question_hash CHAR(64) NOT NULL,
    option_a VARCHAR(500) NOT NULL,
    option_b VARCHAR(500) NOT NULL,
    option_c VARCHAR(500) NOT NULL,
    option_d VARCHAR(500) NOT NULL,
    correct_option ENUM('A', 'B', 'C', 'D') NOT NULL,
    explanation TEXT NOT NULL,
    topic VARCHAR(100) DEFAULT NULL,
    created_by INT NOT NULL,
    status ENUM('approved', 'rejected') NOT NULL DEFAULT 'approved',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE INDEX idx_qb_course_hash (course_id, question_hash),
    INDEX idx_qb_set (question_set_id),
    INDEX idx_qb_course_status (course_id, status),
    INDEX idx_qb_module (module_id),
    INDEX idx_qb_topic (topic),
    INDEX idx_qb_creator (created_by),

    CONSTRAINT fk_qb_set
        FOREIGN KEY (question_set_id) REFERENCES question_sets (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_qb_course
        FOREIGN KEY (course_id) REFERENCES courses (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_qb_module
        FOREIGN KEY (module_id) REFERENCES course_modules (id)
        ON DELETE SET NULL,
    CONSTRAINT fk_qb_creator
        FOREIGN KEY (created_by) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 20. qb_quiz_attempts
-- Student quiz attempts generated automatically from Question Bank MCQs.
-- ============================================================================
CREATE TABLE qb_quiz_attempts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    course_id INT NOT NULL,
    module_id INT DEFAULT NULL,
    question_set_id INT DEFAULT NULL,
    quiz_mode ENUM('practice', 'quick', 'random') NOT NULL DEFAULT 'practice',
    total_questions INT NOT NULL,
    correct_answers INT NOT NULL DEFAULT 0,
    incorrect_answers INT NOT NULL DEFAULT 0,
    unanswered_questions INT NOT NULL DEFAULT 0,
    score INT NOT NULL DEFAULT 0,
    percentage DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    time_taken INT NOT NULL DEFAULT 0,
    status ENUM('in_progress', 'completed') NOT NULL DEFAULT 'in_progress',
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    submitted_at DATETIME DEFAULT NULL,

    INDEX idx_qb_attempts_student (student_id, course_id),
    INDEX idx_qb_attempts_module (module_id),
    INDEX idx_qb_attempts_set (question_set_id),
    INDEX idx_qb_attempts_status (status),

    CONSTRAINT fk_qb_attempts_student
        FOREIGN KEY (student_id) REFERENCES users (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_qb_attempts_course
        FOREIGN KEY (course_id) REFERENCES courses (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_qb_attempts_module
        FOREIGN KEY (module_id) REFERENCES course_modules (id)
        ON DELETE SET NULL,
    CONSTRAINT fk_qb_attempts_set
        FOREIGN KEY (question_set_id) REFERENCES question_sets (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 21. qb_quiz_attempt_answers
-- Individual question selections and grading records per Question Bank attempt.
-- ============================================================================
CREATE TABLE qb_quiz_attempt_answers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    attempt_id INT NOT NULL,
    question_id INT NOT NULL,
    question_order INT NOT NULL DEFAULT 1,
    selected_option ENUM('A', 'B', 'C', 'D') DEFAULT NULL,
    is_correct BOOLEAN NOT NULL DEFAULT FALSE,

    UNIQUE INDEX idx_qb_attempt_question_unique (attempt_id, question_id),
    INDEX idx_qb_attempt_answers_question (question_id),

    CONSTRAINT fk_qb_ans_attempt
        FOREIGN KEY (attempt_id) REFERENCES qb_quiz_attempts (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_qb_ans_question
        FOREIGN KEY (question_id) REFERENCES question_bank_questions (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 22. chat_rooms
-- Dedicated community chat room per course (1:1 relationship with courses).
-- ============================================================================
CREATE TABLE chat_rooms (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE INDEX idx_chat_rooms_course (course_id),

    CONSTRAINT fk_chat_rooms_course
        FOREIGN KEY (course_id) REFERENCES courses (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 23. chat_messages
-- Course community discussions supporting replies, code snippets, and pins.
-- ============================================================================
CREATE TABLE chat_messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    room_id INT NOT NULL,
    course_id INT NOT NULL,
    sender_id INT NOT NULL,
    parent_message_id INT DEFAULT NULL,
    message_type ENUM('text', 'code', 'question', 'solution', 'resource', 'announcement') NOT NULL DEFAULT 'text',
    content TEXT NOT NULL,
    code_language VARCHAR(40) DEFAULT NULL,
    code_snippet TEXT DEFAULT NULL,
    resource_url VARCHAR(500) DEFAULT NULL,
    is_edited BOOLEAN NOT NULL DEFAULT FALSE,
    edited_at DATETIME DEFAULT NULL,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by INT DEFAULT NULL,
    deleted_at DATETIME DEFAULT NULL,
    is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
    pinned_by INT DEFAULT NULL,
    pinned_at DATETIME DEFAULT NULL,
    is_accepted_solution BOOLEAN NOT NULL DEFAULT FALSE,
    accepted_by INT DEFAULT NULL,
    accepted_at DATETIME DEFAULT NULL,
    is_verified_solution BOOLEAN NOT NULL DEFAULT FALSE,
    verified_by INT DEFAULT NULL,
    verified_at DATETIME DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_chat_msg_room_id (room_id, id),
    INDEX idx_chat_msg_course_created (course_id, created_at),
    INDEX idx_chat_msg_sender (sender_id),
    INDEX idx_chat_msg_parent (parent_message_id),
    INDEX idx_chat_msg_pinned (room_id, is_pinned),

    CONSTRAINT fk_chat_msg_room
        FOREIGN KEY (room_id) REFERENCES chat_rooms (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_chat_msg_course
        FOREIGN KEY (course_id) REFERENCES courses (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_chat_msg_sender
        FOREIGN KEY (sender_id) REFERENCES users (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_chat_msg_parent
        FOREIGN KEY (parent_message_id) REFERENCES chat_messages (id)
        ON DELETE SET NULL,
    CONSTRAINT fk_chat_msg_deleted_by
        FOREIGN KEY (deleted_by) REFERENCES users (id)
        ON DELETE SET NULL,
    CONSTRAINT fk_chat_msg_pinned_by
        FOREIGN KEY (pinned_by) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 24. chat_message_reactions
-- Emoji reactions toggled by enrolled students and course teachers.
-- ============================================================================
CREATE TABLE chat_message_reactions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    message_id INT NOT NULL,
    user_id INT NOT NULL,
    emoji VARCHAR(16) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE INDEX idx_chat_reaction_unique (message_id, user_id, emoji),
    INDEX idx_chat_reaction_user (user_id),

    CONSTRAINT fk_chat_reaction_message
        FOREIGN KEY (message_id) REFERENCES chat_messages (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_chat_reaction_user
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 25. chat_message_reports
-- Abuse/harassment/spam reports submitted by students for teacher review.
-- ============================================================================
CREATE TABLE chat_message_reports (
    id INT AUTO_INCREMENT PRIMARY KEY,
    message_id INT NOT NULL,
    course_id INT NOT NULL,
    reporter_id INT NOT NULL,
    reason ENUM('abusive_language', 'harassment', 'spam', 'inappropriate_content', 'misinformation', 'other') NOT NULL,
    description TEXT DEFAULT NULL,
    status ENUM('pending', 'under_review', 'resolved', 'rejected') NOT NULL DEFAULT 'pending',
    reviewed_by INT DEFAULT NULL,
    resolution_note TEXT DEFAULT NULL,
    reviewed_at DATETIME DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE INDEX idx_chat_report_unique (message_id, reporter_id),
    INDEX idx_chat_report_course_status (course_id, status),
    INDEX idx_chat_report_reporter (reporter_id),

    CONSTRAINT fk_chat_report_message
        FOREIGN KEY (message_id) REFERENCES chat_messages (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_chat_report_course
        FOREIGN KEY (course_id) REFERENCES courses (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_chat_report_reporter
        FOREIGN KEY (reporter_id) REFERENCES users (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_chat_report_reviewer
        FOREIGN KEY (reviewed_by) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 26. chat_blocked_users
-- Course-specific chat blocks imposed and lifted by course teachers.
-- ============================================================================
CREATE TABLE chat_blocked_users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    student_id INT NOT NULL,
    teacher_id INT DEFAULT NULL,
    reason TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    blocked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    unblocked_at DATETIME DEFAULT NULL,
    unblocked_by INT DEFAULT NULL,

    INDEX idx_chat_block_lookup (course_id, student_id, is_active),
    INDEX idx_chat_block_student (student_id),

    CONSTRAINT fk_chat_block_course
        FOREIGN KEY (course_id) REFERENCES courses (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_chat_block_student
        FOREIGN KEY (student_id) REFERENCES users (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_chat_block_teacher
        FOREIGN KEY (teacher_id) REFERENCES users (id)
        ON DELETE SET NULL,
    CONSTRAINT fk_chat_block_unblocker
        FOREIGN KEY (unblocked_by) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 27. chat_message_reads
-- Tracks per-user last read message ID and last seen timestamp per chat room.
-- ============================================================================
CREATE TABLE chat_message_reads (
    id INT AUTO_INCREMENT PRIMARY KEY,
    room_id INT NOT NULL,
    user_id INT NOT NULL,
    last_read_message_id INT DEFAULT NULL,
    last_seen_at DATETIME DEFAULT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE INDEX idx_chat_read_unique (room_id, user_id),
    INDEX idx_chat_read_seen (room_id, last_seen_at),

    CONSTRAINT fk_chat_read_room
        FOREIGN KEY (room_id) REFERENCES chat_rooms (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_chat_read_user
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_chat_read_msg
        FOREIGN KEY (last_read_message_id) REFERENCES chat_messages (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 28. chat_moderation_logs
-- Audit history of profanity blocks, deletes, pins, reports, and user blocks.
-- ============================================================================
CREATE TABLE chat_moderation_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    actor_id INT DEFAULT NULL,
    target_user_id INT DEFAULT NULL,
    message_id INT DEFAULT NULL,
    action VARCHAR(60) NOT NULL,
    details TEXT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_chat_modlog_course (course_id, created_at),
    INDEX idx_chat_modlog_target (target_user_id),

    CONSTRAINT fk_chat_modlog_course
        FOREIGN KEY (course_id) REFERENCES courses (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_chat_modlog_actor
        FOREIGN KEY (actor_id) REFERENCES users (id)
        ON DELETE SET NULL,
    CONSTRAINT fk_chat_modlog_target
        FOREIGN KEY (target_user_id) REFERENCES users (id)
        ON DELETE SET NULL,
    CONSTRAINT fk_chat_modlog_message
        FOREIGN KEY (message_id) REFERENCES chat_messages (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 29. assignment_attachments
-- Stores one or more teacher attachment files per assignment.
-- ============================================================================
CREATE TABLE assignment_attachments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    assignment_id INT NOT NULL,
    file_url VARCHAR(500) NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    mime_type VARCHAR(150) DEFAULT NULL,
    file_size INT DEFAULT NULL,
    uploaded_by INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_assign_attach_assignment (assignment_id),

    CONSTRAINT fk_assign_attach_assignment
        FOREIGN KEY (assignment_id) REFERENCES assignments (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_assign_attach_uploader
        FOREIGN KEY (uploaded_by) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 30. assignment_submission_versions
-- Preserves immutable student submission file/text snapshots across resubmissions.
-- ============================================================================
CREATE TABLE assignment_submission_versions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    submission_id INT NOT NULL,
    version_number INT NOT NULL,
    file_url VARCHAR(500) DEFAULT NULL,
    original_filename VARCHAR(255) DEFAULT NULL,
    mime_type VARCHAR(150) DEFAULT NULL,
    file_size INT DEFAULT NULL,
    submission_text TEXT DEFAULT NULL,
    is_late BOOLEAN NOT NULL DEFAULT FALSE,
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE INDEX idx_sub_ver_unique (submission_id, version_number),
    INDEX idx_sub_ver_submission (submission_id),

    CONSTRAINT fk_sub_ver_submission
        FOREIGN KEY (submission_id) REFERENCES assignment_submissions (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 31. assignment_evaluation_history
-- Audit trail of teacher evaluations, incomplete flags, and resubmission reopens.
-- ============================================================================
CREATE TABLE assignment_evaluation_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    submission_id INT NOT NULL,
    version_number INT NOT NULL DEFAULT 1,
    evaluator_id INT DEFAULT NULL,
    marks INT DEFAULT NULL,
    max_marks INT NOT NULL DEFAULT 100,
    status ENUM('evaluated', 'incomplete', 'needs_resubmission') NOT NULL,
    feedback TEXT DEFAULT NULL,
    incomplete_reason TEXT DEFAULT NULL,
    evaluated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_eval_hist_submission (submission_id, evaluated_at),
    INDEX idx_eval_hist_evaluator (evaluator_id),

    CONSTRAINT fk_eval_hist_submission
        FOREIGN KEY (submission_id) REFERENCES assignment_submissions (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_eval_hist_evaluator
        FOREIGN KEY (evaluator_id) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 32. teacher_approval_logs
-- Audit log for admin teacher creation, invitations, approvals, and suspensions.
-- ============================================================================
CREATE TABLE teacher_approval_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    teacher_id INT NOT NULL,
    action ENUM('CREATED', 'INVITED', 'APPROVED', 'REJECTED', 'ACTIVATED', 'SUSPENDED', 'COURSES_UPDATED') NOT NULL,
    actor_id INT DEFAULT NULL,
    reason VARCHAR(500) DEFAULT NULL,
    details TEXT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_teacher_logs_teacher (teacher_id, created_at),
    INDEX idx_teacher_logs_actor (actor_id),

    CONSTRAINT fk_teacher_logs_teacher
        FOREIGN KEY (teacher_id) REFERENCES users (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_teacher_logs_actor
        FOREIGN KEY (actor_id) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Re-enable foreign key checks
SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================================
-- Schema creation complete.
-- Run seed.sql next to populate with sample data.
-- ============================================================================
