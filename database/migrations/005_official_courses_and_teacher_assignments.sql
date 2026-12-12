-- ============================================================================
-- Migration 005: Official 8 PGCP Courses & Multi-Teacher Assignments
-- Safe additive migration: preserves all existing course IDs, enrollments,
-- modules, question bank items, and chat history.
-- ============================================================================

USE edusphere;

CREATE TABLE IF NOT EXISTS course_teachers (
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

-- 1. Backfill primary course owners from courses.teacher_id
INSERT IGNORE INTO course_teachers (course_id, teacher_id)
SELECT c.id, c.teacher_id
FROM courses c
JOIN users u ON u.id = c.teacher_id
WHERE u.role = 'teacher';

-- 2. Map Prof. James Anderson (seeded instructor) to his 4 PGCP courses if present
INSERT IGNORE INTO course_teachers (course_id, teacher_id)
SELECT c.id, u.id
FROM courses c
JOIN users u ON u.email = 'james.anderson@edusphere.com' AND u.role = 'teacher'
WHERE c.course_code IN ('PGCP-VLSI', 'PGCP-ESD', 'PGCP-BDA', 'PGCP-CSF');

-- 3. Map existing instructor Harsh (saurangpateharsh@gmail.com) to official PGCP courses if present
INSERT IGNORE INTO course_teachers (course_id, teacher_id)
SELECT c.id, u.id
FROM courses c
JOIN users u ON u.email = 'saurangpateharsh@gmail.com' AND u.role = 'teacher'
WHERE c.course_code IN (
  'PGCP-AC', 'PGCP-MC', 'PGCP-VLSI', 'PGCP-ESD',
  'PGCP-AI', 'PGCP-BDA', 'PGCP-ITISS', 'PGCP-CSF'
);

-- 4. Guarantee one shared chat room exists for every official PGCP course
INSERT IGNORE INTO chat_rooms (course_id)
SELECT c.id
FROM courses c
WHERE c.course_code IN (
  'PGCP-AC', 'PGCP-MC', 'PGCP-VLSI', 'PGCP-ESD',
  'PGCP-AI', 'PGCP-BDA', 'PGCP-ITISS', 'PGCP-CSF'
);
