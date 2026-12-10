-- ============================================================================
-- EduSphere AI Learning Management System - Seed Data
-- ============================================================================
-- Populates the database with sample data for development and testing.
-- Run schema.sql first before executing this file.
-- ============================================================================

USE edusphere;

-- All user passwords are "password123"
-- bcrypt hash: $2b$10$ZWF0nz3Cds0NIbTLyhT6B.HbJq33JImKJZdxlSMz9xB58UX7Hbkl.

-- ============================================================================
-- Users: 2 Teachers + 3 Students
-- ============================================================================
INSERT INTO users (id, full_name, email, password, role, avatar_url, is_email_verified) VALUES
(1, 'Dr. Sarah Mitchell', 'sarah.mitchell@edusphere.com', '$2b$10$ZWF0nz3Cds0NIbTLyhT6B.HbJq33JImKJZdxlSMz9xB58UX7Hbkl.', 'teacher', NULL, TRUE),
(2, 'Prof. James Anderson', 'james.anderson@edusphere.com', '$2b$10$ZWF0nz3Cds0NIbTLyhT6B.HbJq33JImKJZdxlSMz9xB58UX7Hbkl.', 'teacher', NULL, TRUE),
(3, 'Alice Johnson', 'alice.johnson@edusphere.com', '$2b$10$ZWF0nz3Cds0NIbTLyhT6B.HbJq33JImKJZdxlSMz9xB58UX7Hbkl.', 'student', NULL, TRUE),
(4, 'Bob Williams', 'bob.williams@edusphere.com', '$2b$10$ZWF0nz3Cds0NIbTLyhT6B.HbJq33JImKJZdxlSMz9xB58UX7Hbkl.', 'student', NULL, TRUE),
(5, 'Charlie Davis', 'charlie.davis@edusphere.com', '$2b$10$ZWF0nz3Cds0NIbTLyhT6B.HbJq33JImKJZdxlSMz9xB58UX7Hbkl.', 'student', NULL, TRUE);

-- ============================================================================
-- Courses: 8 C-DAC PGCP courses across 4 categories
-- ============================================================================
INSERT INTO courses (id, title, description, course_code, category, thumbnail_url, teacher_id) VALUES
(1, 'Post Graduate Certificate Programme in Advanced Computing', 'Comprehensive programme covering Core Java, Enterprise Java, Web Technologies, Database Systems, and Software Engineering.', 'PGCP-AC', 'Software Development', '/uploads/thumbnails/cpac.jpg', 1),
(2, 'Post Graduate Certificate Programme in Mobile Computing', 'Hands-on training in Android, iOS, cross-platform mobile development, REST APIs, and mobile UI/UX architecture.', 'PGCP-MC', 'Software Development', '/uploads/thumbnails/cpmc.jpg', 1),
(3, 'Post Graduate Certificate Programme in VLSI Design', 'Specialised programme covering Digital VLSI, HDL Verification, CMOS Design, Static Timing Analysis, and ASIC flows.', 'PGCP-VLSI', 'Electronics & Software', '/uploads/thumbnails/cpvlsi.png', 2),
(4, 'Post Graduate Certificate Programme in Embedded Systems Design', 'Deep dive into microcontrollers, RTOS, Embedded C, IoT protocols, and hardware-software co-design.', 'PGCP-ESD', 'Electronics & Software', '/uploads/thumbnails/cpesd.jpg', 2),
(5, 'Post Graduate Certificate Programme in Artificial Intelligence', 'Master machine learning, deep neural networks, natural language processing, computer vision, and generative AI.', 'PGCP-AI', 'Artificial Intelligence & Data Science', '/uploads/thumbnails/cpai.png', 1),
(6, 'Post Graduate Certificate Programme in Big Data Analytics', 'Master Python, Apache Spark, Hadoop, data warehousing, machine learning pipelines, and analytics dashboards.', 'PGCP-BDA', 'Artificial Intelligence & Data Science', '/uploads/thumbnails/cpbda.jpg', 2),
(7, 'Post Graduate Certificate Programme in IT Infrastructure, Systems and Security', 'Learn Linux administration, cloud infrastructure, enterprise networking, DevOps, and cybersecurity defense.', 'PGCP-ITISS', 'Security & Blockchain', '/uploads/thumbnails/cpitiss.jpg', 1),
(8, 'Post Graduate Certificate Programme in Cyber Security & Forensics', 'Hands-on training in ethical hacking, digital forensics, incident response, threat intelligence, and network defense.', 'PGCP-CSF', 'Security & Blockchain', '/uploads/thumbnails/cpcsf.jpeg', 2);

-- ============================================================================
-- Course Enrollments: Students enrolled in courses
-- ============================================================================
INSERT INTO course_enrollments (course_id, student_id) VALUES
-- Alice is enrolled in PGCP-AC, PGCP-MC, PGCP-AI
(1, 3),
(2, 3),
(5, 3),
-- Bob is enrolled in PGCP-AC, PGCP-ESD, PGCP-BDA
(1, 4),
(4, 4),
(6, 4),
-- Charlie is enrolled in PGCP-MC, PGCP-BDA, PGCP-ITISS
(2, 5),
(6, 5),
(7, 5);

-- ============================================================================
-- Assignments: 5 assignments across courses
-- ============================================================================
INSERT INTO assignments (id, course_id, title, description, instructions, due_date, max_marks, allow_late_submission) VALUES
(1, 1, 'Core Java Collections & Streams', 'Implement thread-safe collection pipelines using Java 17 Streams and Comparators.', 'Complete all 5 problem statements in Java. Include unit tests and submit as a PDF or ZIP report.', '2026-12-15 23:59:59', 50, FALSE),
(2, 1, 'Layered Architecture & REST APIs', 'Design clean controller-service-repository layers with validation.', 'Create a modular Spring/Node REST API with error handling and OpenAPI documentation. Submit a ZIP or PDF.', '2026-12-20 23:59:59', 100, TRUE),
(3, 2, 'Responsive Mobile Companion UI', 'Build a multi-screen Android/React Native prototype with offline persistence.', 'Create at least 4 screens: Home, Modules, Practice, and Profile. Must handle portrait and landscape layouts. Submit a ZIP file.', '2026-12-18 23:59:59', 100, TRUE),
(4, 4, 'RTOS Task Scheduling Lab', 'Implement priority-based preemptive task scheduling on FreeRTOS.', 'Implement 3 periodic tasks using semaphores and message queues. Submit your source code and timing diagram.', '2026-12-22 23:59:59', 80, FALSE),
(5, 6, 'Distributed Data Pipeline Design', 'Design an ETL and Spark aggregation pipeline for streaming analytics.', 'Identify at least 6 data transformations, partitioning keys, and schema constraints. Submit as a PDF.', '2026-12-25 23:59:59', 60, TRUE);

-- ============================================================================
-- Assignment Submissions: Sample submissions
-- ============================================================================
INSERT INTO assignment_submissions (assignment_id, student_id, file_url, submission_text, submitted_at, marks, feedback, evaluated_at, status) VALUES
-- Alice submitted and was evaluated for Assignment 1
(1, 3, '/uploads/submissions/alice_java_streams.pdf', NULL, '2026-12-14 18:30:00', 45, 'Excellent work! Very clean stream pipelines and exception handling. Minor note on comparator edge case.', '2026-12-16 10:00:00', 'evaluated'),
-- Bob submitted Assignment 1 (not yet evaluated)
(1, 4, '/uploads/submissions/bob_java_streams.pdf', NULL, '2026-12-15 22:45:00', NULL, NULL, NULL, 'submitted'),
-- Alice submitted Assignment 3
(3, 3, '/uploads/submissions/alice_mobile_ui.zip', 'Built responsive navigation and local storage caching with clean Material components.', '2026-12-17 14:00:00', NULL, NULL, NULL, 'submitted'),
-- Charlie submitted Assignment 5 (evaluated)
(5, 5, '/uploads/submissions/charlie_spark_pipeline.pdf', NULL, '2026-12-24 09:15:00', 55, 'Strong Spark partitioning strategy overall. Consider broadcasting smaller lookup tables.', '2026-12-26 11:30:00', 'evaluated');

-- ============================================================================
-- Questions: Question bank (12 questions across courses)
-- ============================================================================
INSERT INTO questions (id, course_id, question_text, option_a, option_b, option_c, option_d, correct_answer, difficulty, topic, explanation) VALUES
-- PGCP-AC Questions
(1, 1, 'What does JVM stand for in Java architecture?', 'Java Virtual Machine', 'Java Variable Manager', 'Joint Virtual Module', 'Java Verified Memory', 'A', 'easy', 'Java Internals', 'JVM stands for Java Virtual Machine, which executes compiled Java bytecode across platforms.'),
(2, 1, 'Which of the following is NOT a core OOP principle?', 'Encapsulation', 'Polymorphism', 'Inheritance', 'Compilation', 'D', 'easy', 'OOP Concepts', 'Compilation is a build step, not an OOP principle. Core OOP principles include encapsulation, inheritance, polymorphism, and abstraction.'),
(3, 1, 'Which HTTP method is idempotent and typically replaces an entire resource?', 'POST', 'PUT', 'PATCH', 'CONNECT', 'B', 'medium', 'Web APIs', 'PUT is idempotent and replaces the target resource with the request payload.'),
(4, 1, 'Which data structure uses FIFO (First In, First Out) principle?', 'Stack', 'Queue', 'Tree', 'Graph', 'B', 'easy', 'Data Structures', 'A Queue follows the FIFO principle where the first element added is the first one removed.'),
-- PGCP-MC Questions
(5, 2, 'Which Android component handles background operations without a user interface?', 'Activity', 'Service', 'Layout', 'Toast', 'B', 'easy', 'Android Fundamentals', 'A Service runs in the background to perform long-running operations without providing a UI.'),
(6, 2, 'What does APK stand for in Android development?', 'Android Package Kit', 'Application Program Kernel', 'Android Platform Key', 'Adaptive Process Kit', 'A', 'easy', 'Mobile Build', 'APK stands for Android Package Kit, the package file format used by Android to distribute apps.'),
(7, 2, 'Which file declares app permissions, activities, and metadata in an Android project?', 'build.gradle', 'strings.xml', 'AndroidManifest.xml', 'proguard-rules.pro', 'C', 'easy', 'Android Manifest', 'AndroidManifest.xml declares essential app information including permissions and components.'),
-- PGCP-AI Questions
(8, 5, 'Which activation function outputs values strictly between 0 and 1?', 'ReLU', 'Sigmoid', 'Tanh', 'Linear', 'B', 'medium', 'Neural Networks', 'The Sigmoid function maps any real number into the range (0, 1), useful for binary probabilities.'),
(9, 5, 'Which sorting algorithm has O(n log n) guaranteed worst-case time complexity?', 'Bubble Sort', 'Selection Sort', 'Merge Sort', 'Insertion Sort', 'C', 'medium', 'Algorithms', 'Merge Sort guarantees O(n log n) worst-case time complexity using divide-and-conquer.'),
(10, 5, 'What technique prevents neural networks from overfitting by randomly disabling neurons during training?', 'Pooling', 'Dropout', 'Tokenization', 'Stemming', 'B', 'medium', 'Deep Learning', 'Dropout randomly zeros out a fraction of neurons during training to prevent co-adaptation and reduce overfitting.'),
-- PGCP-BDA Questions
(11, 6, 'What does SQL stand for?', 'Structured Query Language', 'Sequential Query Language', 'Standard Query Language', 'Simple Query Language', 'A', 'easy', 'SQL Basics', 'SQL stands for Structured Query Language, used to manage and query relational data.'),
(12, 6, 'Which Apache Spark abstraction represents an immutable distributed collection of objects?', 'ThreadPool', 'RDD', 'Socket', 'Cursor', 'B', 'hard', 'Distributed Computing', 'RDD (Resilient Distributed Dataset) is the fundamental fault-tolerant distributed data structure in Apache Spark.');

-- ============================================================================
-- Quizzes: 3 quizzes
-- ============================================================================
INSERT INTO quizzes (id, course_id, title, description, duration_minutes, max_marks, passing_marks, start_time, end_time, is_published, show_results) VALUES
(1, 1, 'PGCP-AC Core Foundations Quiz', 'Test your knowledge of JVM internals, OOP principles, HTTP APIs, and data structures.', 20, 4, 2, '2026-12-01 09:00:00', '2026-12-31 23:59:59', TRUE, TRUE),
(2, 5, 'AI & Machine Learning Mid-Term Quiz', 'Covers activation functions, neural network regularization, and algorithm complexity.', 30, 3, 2, '2026-12-10 10:00:00', '2026-12-31 23:59:59', TRUE, TRUE),
(3, 6, 'Big Data & SQL Basics Quiz', 'A quick quiz on SQL fundamentals and Apache Spark distributed abstractions.', 15, 2, 1, '2026-12-15 08:00:00', '2026-12-31 23:59:59', FALSE, TRUE);

-- ============================================================================
-- Quiz Questions: Link questions to quizzes
-- ============================================================================
INSERT INTO quiz_questions (quiz_id, question_id, marks, question_order) VALUES
-- PGCP-AC Quiz (4 questions)
(1, 1, 1, 1),
(1, 2, 1, 2),
(1, 3, 1, 3),
(1, 4, 1, 4),
-- AI & ML Mid-Term Quiz (3 questions)
(2, 8, 1, 1),
(2, 9, 1, 2),
(2, 10, 1, 3),
-- Big Data & SQL Basics Quiz (2 questions)
(3, 11, 1, 1),
(3, 12, 1, 2);

-- ============================================================================
-- Quiz Attempts: Sample attempts
-- ============================================================================
INSERT INTO quiz_attempts (id, quiz_id, student_id, started_at, completed_at, total_marks, is_completed) VALUES
-- Alice completed PGCP-AC Core Foundations Quiz
(1, 1, 3, '2026-12-05 10:00:00', '2026-12-05 10:15:00', 3, TRUE),
-- Bob completed PGCP-AC Core Foundations Quiz
(2, 1, 4, '2026-12-06 14:00:00', '2026-12-06 14:18:00', 4, TRUE),
-- Alice completed AI & ML Mid-Term Quiz
(3, 2, 3, '2026-12-12 11:00:00', '2026-12-12 11:25:00', 2, TRUE);

-- ============================================================================
-- Quiz Answers: Sample answers for attempts
-- ============================================================================
INSERT INTO quiz_answers (attempt_id, question_id, selected_answer, is_correct) VALUES
-- Alice's PGCP-AC answers (3/4 correct)
(1, 1, 'A', TRUE),
(1, 2, 'D', TRUE),
(1, 3, 'A', FALSE),
(1, 4, 'B', TRUE),
-- Bob's PGCP-AC answers (4/4 correct)
(2, 1, 'A', TRUE),
(2, 2, 'D', TRUE),
(2, 3, 'B', TRUE),
(2, 4, 'B', TRUE),
-- Alice's AI & ML answers (2/3 correct)
(3, 8, 'B', TRUE),
(3, 9, 'C', TRUE),
(3, 10, 'A', FALSE);

-- ============================================================================
-- Attendance: Sample attendance records
-- ============================================================================
INSERT INTO attendance (course_id, student_id, date, status, marked_by) VALUES
-- PGCP-AC attendance for Dec 1-3
(1, 3, '2026-12-01', 'present', 1),
(1, 4, '2026-12-01', 'present', 1),
(1, 3, '2026-12-02', 'present', 1),
(1, 4, '2026-12-02', 'absent', 1),
(1, 3, '2026-12-03', 'late', 1),
(1, 4, '2026-12-03', 'present', 1),
-- PGCP-MC attendance for Dec 1-2
(2, 3, '2026-12-01', 'present', 1),
(2, 5, '2026-12-01', 'absent', 1),
(2, 3, '2026-12-02', 'present', 1),
(2, 5, '2026-12-02', 'present', 1),
-- PGCP-BDA attendance for Dec 1
(6, 4, '2026-12-01', 'present', 2),
(6, 5, '2026-12-01', 'late', 2);

-- ============================================================================
-- Study Materials: Sample resources
-- ============================================================================
INSERT INTO study_materials (course_id, title, description, file_url, external_link, material_type, topic, uploaded_by) VALUES
(1, 'Core Java & JVM Internals - Lecture Notes', 'Comprehensive lecture notes covering JVM memory areas, OOP, and Collections.', '/uploads/materials/pgcp_ac_java_notes.pdf', NULL, 'pdf', 'Java Internals', 1),
(2, 'Android Lifecycle & Jetpack Architecture', 'Official guide to Activity/Fragment lifecycles and ViewModel state handling.', NULL, 'https://developer.android.com/guide/components/activities/activity-lifecycle', 'link', 'Android Fundamentals', 1),
(5, 'Neural Networks & Backpropagation Guide', 'Step-by-step mathematical guide to forward pass, loss functions, and gradient descent.', '/uploads/materials/pgcp_ai_nn_guide.pdf', NULL, 'pdf', 'Neural Networks', 1),
(6, 'Apache Spark RDD & DataFrame Reference', 'Quick reference sheet for Spark transformations, actions, and partitioning.', '/uploads/materials/pgcp_bda_spark_ref.pdf', NULL, 'pdf', 'Distributed Computing', 2),
(7, 'Linux System Administration Essentials', 'Essential commands for permissions, systemd services, networking, and firewall rules.', NULL, 'https://linuxjourney.com/', 'link', 'Linux Administration', 1);

-- ============================================================================
-- AI Conversations: Sample conversation
-- ============================================================================
INSERT INTO ai_conversations (id, user_id, title) VALUES
(1, 3, 'Help with Binary Conversions'),
(2, 4, 'Explain Merge Sort');

-- ============================================================================
-- AI Messages: Sample messages
-- ============================================================================
INSERT INTO ai_messages (conversation_id, role, content) VALUES
(1, 'user', 'Can you explain how to convert the decimal number 42 to binary?'),
(1, 'assistant', 'To convert 42 from decimal to binary, you can use the division-by-2 method:\n\n1. 42 ÷ 2 = 21, remainder 0\n2. 21 ÷ 2 = 10, remainder 1\n3. 10 ÷ 2 = 5, remainder 0\n4. 5 ÷ 2 = 2, remainder 1\n5. 2 ÷ 2 = 1, remainder 0\n6. 1 ÷ 2 = 0, remainder 1\n\nReading the remainders from bottom to top: **42 in binary is 101010**.'),
(1, 'user', 'What about converting binary 11011 to decimal?'),
(1, 'assistant', 'To convert binary 11011 to decimal, multiply each bit by its positional power of 2:\n\n| Position | 4 | 3 | 2 | 1 | 0 |\n|----------|---|---|---|---|---|\n| Bit      | 1 | 1 | 0 | 1 | 1 |\n| Value    | 16| 8 | 0 | 2 | 1 |\n\nSum: 16 + 8 + 0 + 2 + 1 = **27**\n\nSo binary 11011 equals decimal **27**.'),
(2, 'user', 'Can you explain how merge sort works?'),
(2, 'assistant', 'Merge Sort is a divide-and-conquer sorting algorithm:\n\n**Steps:**\n1. **Divide**: Split the array into two halves\n2. **Conquer**: Recursively sort each half\n3. **Merge**: Combine the two sorted halves into one sorted array\n\n**Example with [38, 27, 43, 3]:**\n- Split: [38, 27] and [43, 3]\n- Split further: [38], [27], [43], [3]\n- Merge: [27, 38] and [3, 43]\n- Final merge: [3, 27, 38, 43]\n\n**Time Complexity:** O(n log n) for all cases\n**Space Complexity:** O(n) for the temporary arrays\n\nIt''s stable and predictable, making it great for large datasets!');

-- ============================================================================
-- Notifications: Sample notifications
-- ============================================================================
INSERT INTO notifications (user_id, title, message, type, is_read, reference_id, reference_type) VALUES
(3, 'Assignment Graded', 'Your submission for "Core Java Collections & Streams" has been evaluated. You scored 45/50.', 'grade', TRUE, 1, 'assignment_submission'),
(3, 'New Assignment Posted', 'A new assignment "Layered Architecture & REST APIs" has been posted in PGCP-AC.', 'assignment', TRUE, 2, 'assignment'),
(4, 'New Quiz Available', 'A new quiz "PGCP-AC Core Foundations Quiz" is available in PGCP-AC. Due by Dec 31.', 'quiz', FALSE, 1, 'quiz'),
(5, 'New Assignment Posted', 'A new assignment "Distributed Data Pipeline Design" has been posted in PGCP-BDA.', 'assignment', FALSE, 5, 'assignment'),
(5, 'Assignment Graded', 'Your submission for "Distributed Data Pipeline Design" has been evaluated. You scored 55/60.', 'grade', FALSE, 5, 'assignment_submission'),
(3, 'New Study Material', 'New study material "Core Java & JVM Internals - Lecture Notes" has been uploaded in PGCP-AC.', 'material', TRUE, 1, 'study_material'),
(4, 'Attendance Marked', 'Your attendance for PGCP-AC on Dec 2 was marked as Absent.', 'attendance', FALSE, NULL, 'attendance');

-- ============================================================================
-- Seed data insertion complete.
-- Run pgcp_mc_syllabus.sql next to populate all 10 PGCP-MC syllabus modules.
-- ============================================================================
