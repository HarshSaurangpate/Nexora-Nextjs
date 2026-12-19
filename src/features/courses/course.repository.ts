import { execute, queryOne, queryRows } from '@/lib/db/pool';
import {
  OFFICIAL_COURSE_CODES,
  sortCoursesCanonically,
} from '@/lib/courses/official-courses';
import { Course, CourseModule, EnrolledStudent } from '@/types';
import { ensureCourseStandardsSchema } from './course.schema';

export const courseRepository = {
  async findAll(teacherId: number | null = null): Promise<Course[]> {
    await ensureCourseStandardsSchema();
    let query = `
      SELECT c.*, u.full_name AS teacher_name,
        (SELECT COUNT(*)::int FROM course_enrollments WHERE course_id = c.id) AS student_count,
        (SELECT COUNT(*)::int FROM course_modules WHERE course_id = c.id) AS module_count
      FROM courses c
      JOIN users u ON c.teacher_id = u.id
      WHERE c.course_code = ANY($1::text[])
    `;
    const params: unknown[] = [[...OFFICIAL_COURSE_CODES]];

    if (teacherId) {
      params.push(teacherId);
      const tidParam = `$${params.length}`;
      query += ` AND (c.teacher_id = ${tidParam} OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = ${tidParam}))`;
    }

    query += ' ORDER BY c.id ASC';
    const rows = await queryRows<Course>(query, params);
    return sortCoursesCanonically(rows);
  },

  async findById(id: number): Promise<Course | null> {
    return queryOne<Course>(
      `SELECT c.*, u.full_name AS teacher_name, u.email AS teacher_email,
        (SELECT COUNT(*)::int FROM course_enrollments WHERE course_id = c.id) AS student_count
       FROM courses c
       JOIN users u ON c.teacher_id = u.id
       WHERE c.id = $1`,
      [id]
    );
  },

  async findByCode(courseCode: string): Promise<Course | null> {
    return queryOne<Course>(
      'SELECT * FROM courses WHERE course_code = $1',
      [courseCode]
    );
  },

  async create(courseData: {
    title: string;
    description?: string | null;
    course_code: string;
    category?: string | null;
    thumbnail_url?: string | null;
    teacher_id: number;
  }): Promise<Course> {
    const {
      title,
      description,
      course_code,
      category,
      thumbnail_url,
      teacher_id,
    } = courseData;
    const inserted = await queryOne<{ id: number }>(
      `INSERT INTO courses (title, description, course_code, category, thumbnail_url, teacher_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [
        title,
        description || null,
        course_code,
        category || null,
        thumbnail_url || null,
        teacher_id,
      ]
    );
    return (await this.findById(Number(inserted!.id)))!;
  },

  async update(
    id: number,
    data: Partial<{
      title: string;
      description: string | null;
      course_code: string;
      category: string | null;
      thumbnail_url: string | null;
    }>
  ): Promise<Course | null> {
    const fields: string[] = [];
    const values: unknown[] = [];

    const allowedFields = [
      'title',
      'description',
      'course_code',
      'category',
      'thumbnail_url',
    ] as const;

    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        values.push(data[field] === '' ? null : data[field]);
        fields.push(`${field} = $${values.length}`);
      }
    }

    if (fields.length === 0) return this.findById(id);

    fields.push('updated_at = NOW()');
    values.push(id);

    await execute(
      `UPDATE courses SET ${fields.join(', ')} WHERE id = $${values.length}`,
      values
    );
    return this.findById(id);
  },

  async delete(id: number): Promise<boolean> {
    const result = await execute('DELETE FROM courses WHERE id = $1', [id]);
    return result.rowCount > 0;
  },

  async getEnrolledStudents(courseId: number): Promise<EnrolledStudent[]> {
    return queryRows<EnrolledStudent>(
      `SELECT u.id, u.full_name, u.email, u.avatar_url, ce.enrolled_at
       FROM course_enrollments ce
       JOIN users u ON ce.student_id = u.id
       WHERE ce.course_id = $1
       ORDER BY ce.enrolled_at DESC`,
      [courseId]
    );
  },

  async enrollStudent(courseId: number, studentId: number): Promise<void> {
    await execute(
      'INSERT INTO course_enrollments (course_id, student_id) VALUES ($1, $2)',
      [courseId, studentId]
    );
  },

  async unenrollStudent(courseId: number, studentId: number): Promise<boolean> {
    const result = await execute(
      'DELETE FROM course_enrollments WHERE course_id = $1 AND student_id = $2',
      [courseId, studentId]
    );
    return result.rowCount > 0;
  },

  async isTeacherAssigned(
    courseId: number,
    teacherId: number
  ): Promise<boolean> {
    await ensureCourseStandardsSchema();
    const row = await queryOne<{ assigned: number }>(
      `SELECT 1 AS assigned
       FROM courses c
       WHERE c.id = $1
         AND c.course_code = ANY($2::text[])
         AND (
           c.teacher_id = $3
           OR EXISTS (
             SELECT 1 FROM course_teachers ct
             WHERE ct.course_id = c.id AND ct.teacher_id = $3
           )
         )
       LIMIT 1`,
      [courseId, [...OFFICIAL_COURSE_CODES], teacherId]
    );
    return row !== null;
  },

  async isEnrolled(courseId: number, studentId: number): Promise<boolean> {
    const row = await queryOne<{ id: number }>(
      'SELECT id FROM course_enrollments WHERE course_id = $1 AND student_id = $2 LIMIT 1',
      [courseId, studentId]
    );
    return row !== null;
  },

  async getStudentCourses(studentId: number): Promise<Course[]> {
    await ensureCourseStandardsSchema();
    const rows = await queryRows<Course>(
      `SELECT c.*, u.full_name AS teacher_name, ce.enrolled_at,
        (SELECT COUNT(*)::int FROM course_enrollments WHERE course_id = c.id) AS student_count
       FROM course_enrollments ce
       JOIN courses c ON ce.course_id = c.id
       JOIN users u ON c.teacher_id = u.id
       WHERE ce.student_id = $1
         AND c.course_code = ANY($2::text[])
       ORDER BY ce.enrolled_at DESC`,
      [studentId, [...OFFICIAL_COURSE_CODES]]
    );
    return sortCoursesCanonically(rows);
  },

  async getAvailableCourses(studentId: number): Promise<Course[]> {
    await ensureCourseStandardsSchema();
    const rows = await queryRows<Course>(
      `SELECT c.*, u.full_name AS teacher_name,
        (SELECT COUNT(*)::int FROM course_enrollments WHERE course_id = c.id) AS student_count,
        (SELECT COUNT(*)::int FROM course_enrollments WHERE course_id = c.id AND student_id = $1) AS is_enrolled
       FROM courses c
       JOIN users u ON c.teacher_id = u.id
       WHERE c.course_code = ANY($2::text[])
       ORDER BY c.id ASC`,
      [studentId, [...OFFICIAL_COURSE_CODES]]
    );
    return sortCoursesCanonically(rows);
  },

  async getModules(courseId: number): Promise<CourseModule[]> {
    return queryRows<CourseModule>(
      'SELECT * FROM course_modules WHERE course_id = $1 ORDER BY module_number ASC, id ASC',
      [courseId]
    );
  },

  async getModuleById(moduleId: number): Promise<CourseModule | null> {
    return queryOne<CourseModule>(
      'SELECT * FROM course_modules WHERE id = $1',
      [moduleId]
    );
  },

  async createModule(data: {
    course_id: number;
    module_number?: number;
    title: string;
    duration_hours?: string | null;
    syllabus_content: string;
  }): Promise<CourseModule> {
    let nextNumber = data.module_number;
    if (!nextNumber) {
      const row = await queryOne<{ next_num: number }>(
        'SELECT COALESCE(MAX(module_number), 0)::int + 1 AS next_num FROM course_modules WHERE course_id = $1',
        [data.course_id]
      );
      nextNumber = Number(row?.next_num ?? 1);
    }

    const inserted = await queryOne<{ id: number }>(
      'INSERT INTO course_modules (course_id, module_number, title, duration_hours, syllabus_content) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [
        data.course_id,
        nextNumber,
        data.title,
        data.duration_hours || null,
        data.syllabus_content,
      ]
    );
    return (await this.getModuleById(Number(inserted!.id)))!;
  },

  async updateModule(
    moduleId: number,
    data: Partial<{
      module_number: number;
      title: string;
      duration_hours: string | null;
      syllabus_content: string;
    }>
  ): Promise<CourseModule | null> {
    const fields: string[] = [];
    const values: unknown[] = [];
    const allowedFields = [
      'module_number',
      'title',
      'duration_hours',
      'syllabus_content',
    ] as const;

    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        values.push(data[field] === '' ? null : data[field]);
        fields.push(`${field} = $${values.length}`);
      }
    }
    if (fields.length === 0) return this.getModuleById(moduleId);

    fields.push('updated_at = NOW()');
    values.push(moduleId);
    await execute(
      `UPDATE course_modules SET ${fields.join(', ')} WHERE id = $${values.length}`,
      values
    );
    return this.getModuleById(moduleId);
  },

  async deleteModule(moduleId: number): Promise<boolean> {
    const result = await execute('DELETE FROM course_modules WHERE id = $1', [
      moduleId,
    ]);
    return result.rowCount > 0;
  },
};
