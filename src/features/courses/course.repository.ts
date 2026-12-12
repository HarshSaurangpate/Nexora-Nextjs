import { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '@/lib/db/pool';
import {
  isOfficialCourseCode,
  OFFICIAL_COURSE_CODES,
  sortCoursesCanonically,
} from '@/lib/courses/official-courses';
import { Course, CourseModule, EnrolledStudent } from '@/types';
import { ensureCourseStandardsSchema } from './course.schema';

const OFFICIAL_CODES_PLACEHOLDERS = OFFICIAL_COURSE_CODES.map(() => '?').join(
  ', '
);

export const courseRepository = {
  async findAll(teacherId: number | null = null): Promise<Course[]> {
    await ensureCourseStandardsSchema();
    let query = `
      SELECT c.*, u.full_name as teacher_name,
        (SELECT COUNT(*) FROM course_enrollments WHERE course_id = c.id) as student_count,
        (SELECT COUNT(*) FROM course_modules WHERE course_id = c.id) as module_count
      FROM courses c
      JOIN users u ON c.teacher_id = u.id
      WHERE c.course_code IN (${OFFICIAL_CODES_PLACEHOLDERS})
    `;
    const params: unknown[] = [...OFFICIAL_COURSE_CODES];

    if (teacherId) {
      query +=
        ' AND (c.teacher_id = ? OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = ?))';
      params.push(teacherId, teacherId);
    }

    query += ' ORDER BY c.id ASC';
    const [rows] = await pool.query<RowDataPacket[]>(query, params);
    return sortCoursesCanonically(rows as Course[]);
  },

  async findById(id: number): Promise<Course | null> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT c.*, u.full_name as teacher_name, u.email as teacher_email,
        (SELECT COUNT(*) FROM course_enrollments WHERE course_id = c.id) as student_count
      FROM courses c
      JOIN users u ON c.teacher_id = u.id
      WHERE c.id = ?`,
      [id]
    );
    return (rows[0] as Course | undefined) ?? null;
  },

  async findByCode(courseCode: string): Promise<Course | null> {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM courses WHERE course_code = ?',
      [courseCode]
    );
    return (rows[0] as Course | undefined) ?? null;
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
    const [result] = await pool.query<ResultSetHeader>(
      'INSERT INTO courses (title, description, course_code, category, thumbnail_url, teacher_id) VALUES (?, ?, ?, ?, ?, ?)',
      [
        title,
        description || null,
        course_code,
        category || null,
        thumbnail_url || null,
        teacher_id,
      ]
    );
    return (await this.findById(result.insertId))!;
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
        fields.push(`${field} = ?`);
        values.push(data[field] === '' ? null : data[field]);
      }
    }

    if (fields.length === 0) return this.findById(id);

    fields.push('updated_at = NOW()');
    values.push(id);

    await pool.query(
      `UPDATE courses SET ${fields.join(', ')} WHERE id = ?`,
      values
    );
    return this.findById(id);
  },

  async delete(id: number): Promise<boolean> {
    const [result] = await pool.query<ResultSetHeader>(
      'DELETE FROM courses WHERE id = ?',
      [id]
    );
    return result.affectedRows > 0;
  },

  async getEnrolledStudents(courseId: number): Promise<EnrolledStudent[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT u.id, u.full_name, u.email, u.avatar_url, ce.enrolled_at
      FROM course_enrollments ce
      JOIN users u ON ce.student_id = u.id
      WHERE ce.course_id = ?
      ORDER BY ce.enrolled_at DESC`,
      [courseId]
    );
    return rows as EnrolledStudent[];
  },

  async enrollStudent(courseId: number, studentId: number): Promise<void> {
    await pool.query(
      'INSERT INTO course_enrollments (course_id, student_id) VALUES (?, ?)',
      [courseId, studentId]
    );
  },

  async unenrollStudent(courseId: number, studentId: number): Promise<boolean> {
    const [result] = await pool.query<ResultSetHeader>(
      'DELETE FROM course_enrollments WHERE course_id = ? AND student_id = ?',
      [courseId, studentId]
    );
    return result.affectedRows > 0;
  },

  async isTeacherAssigned(
    courseId: number,
    teacherId: number
  ): Promise<boolean> {
    const course = await this.findById(courseId);
    if (!course || !isOfficialCourseCode(course.course_code)) return false;
    if (course.teacher_id === teacherId) return true;

    await ensureCourseStandardsSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT id FROM course_teachers WHERE course_id = ? AND teacher_id = ? LIMIT 1',
      [courseId, teacherId]
    );
    return rows.length > 0;
  },

  async isEnrolled(courseId: number, studentId: number): Promise<boolean> {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT id FROM course_enrollments WHERE course_id = ? AND student_id = ?',
      [courseId, studentId]
    );
    return rows.length > 0;
  },

  async getStudentCourses(studentId: number): Promise<Course[]> {
    await ensureCourseStandardsSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT c.*, u.full_name as teacher_name, ce.enrolled_at,
        (SELECT COUNT(*) FROM course_enrollments WHERE course_id = c.id) as student_count
      FROM course_enrollments ce
      JOIN courses c ON ce.course_id = c.id
      JOIN users u ON c.teacher_id = u.id
      WHERE ce.student_id = ?
        AND c.course_code IN (${OFFICIAL_CODES_PLACEHOLDERS})
      ORDER BY ce.enrolled_at DESC`,
      [studentId, ...OFFICIAL_COURSE_CODES]
    );
    return sortCoursesCanonically(rows as Course[]);
  },

  async getAvailableCourses(studentId: number): Promise<Course[]> {
    await ensureCourseStandardsSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT c.*, u.full_name as teacher_name,
        (SELECT COUNT(*) FROM course_enrollments WHERE course_id = c.id) as student_count,
        (SELECT COUNT(*) FROM course_enrollments WHERE course_id = c.id AND student_id = ?) as is_enrolled
      FROM courses c
      JOIN users u ON c.teacher_id = u.id
      WHERE c.course_code IN (${OFFICIAL_CODES_PLACEHOLDERS})
      ORDER BY c.id ASC`,
      [studentId, ...OFFICIAL_COURSE_CODES]
    );
    return sortCoursesCanonically(rows as Course[]);
  },

  async getModules(courseId: number): Promise<CourseModule[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM course_modules WHERE course_id = ? ORDER BY module_number ASC, id ASC',
      [courseId]
    );
    return rows as CourseModule[];
  },

  async getModuleById(moduleId: number): Promise<CourseModule | null> {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM course_modules WHERE id = ?',
      [moduleId]
    );
    return (rows[0] as CourseModule | undefined) ?? null;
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
      const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT COALESCE(MAX(module_number), 0) + 1 as next_num FROM course_modules WHERE course_id = ?',
        [data.course_id]
      );
      nextNumber = Number((rows[0] as { next_num: number })?.next_num ?? 1);
    }

    const [result] = await pool.query<ResultSetHeader>(
      'INSERT INTO course_modules (course_id, module_number, title, duration_hours, syllabus_content) VALUES (?, ?, ?, ?, ?)',
      [
        data.course_id,
        nextNumber,
        data.title,
        data.duration_hours || null,
        data.syllabus_content,
      ]
    );
    return (await this.getModuleById(result.insertId))!;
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
        fields.push(`${field} = ?`);
        values.push(data[field] === '' ? null : data[field]);
      }
    }
    if (fields.length === 0) return this.getModuleById(moduleId);

    fields.push('updated_at = NOW()');
    values.push(moduleId);
    await pool.query(
      `UPDATE course_modules SET ${fields.join(', ')} WHERE id = ?`,
      values
    );
    return this.getModuleById(moduleId);
  },

  async deleteModule(moduleId: number): Promise<boolean> {
    const [result] = await pool.query<ResultSetHeader>(
      'DELETE FROM course_modules WHERE id = ?',
      [moduleId]
    );
    return result.affectedRows > 0;
  },
};
