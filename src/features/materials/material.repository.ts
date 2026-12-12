import { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '@/lib/db/pool';
import { ensureCourseStandardsSchema } from '@/features/courses/course.schema';
import { MaterialType, StudyMaterial } from '@/types';

export const materialRepository = {
  async findByCourse(courseId: number): Promise<StudyMaterial[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT m.*, c.title as course_title, u.full_name as uploaded_by_name
      FROM study_materials m
      JOIN courses c ON m.course_id = c.id
      JOIN users u ON m.uploaded_by = u.id
      WHERE m.course_id = ?
      ORDER BY m.created_at DESC`,
      [courseId]
    );
    return rows as StudyMaterial[];
  },

  async findByTeacher(teacherId: number): Promise<StudyMaterial[]> {
    await ensureCourseStandardsSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT m.*, c.title as course_title, u.full_name as uploaded_by_name
      FROM study_materials m
      JOIN courses c ON m.course_id = c.id
      JOIN users u ON m.uploaded_by = u.id
      WHERE (c.teacher_id = ? OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = ?))
      ORDER BY m.created_at DESC`,
      [teacherId, teacherId]
    );
    return rows as StudyMaterial[];
  },

  async findById(id: number): Promise<StudyMaterial | null> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT m.*, c.title as course_title, c.teacher_id
      FROM study_materials m
      JOIN courses c ON m.course_id = c.id
      WHERE m.id = ?`,
      [id]
    );
    return (rows[0] as StudyMaterial | undefined) ?? null;
  },

  async create(data: {
    course_id: number;
    title: string;
    description?: string | null;
    file_url?: string | null;
    external_link?: string | null;
    material_type?: MaterialType;
    topic?: string | null;
    uploaded_by: number;
  }): Promise<StudyMaterial> {
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO study_materials (course_id, title, description, file_url, external_link, material_type, topic, uploaded_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.course_id,
        data.title,
        data.description || null,
        data.file_url || null,
        data.external_link || null,
        data.material_type || 'other',
        data.topic || null,
        data.uploaded_by,
      ]
    );
    return (await this.findById(result.insertId))!;
  },

  async update(
    id: number,
    data: Partial<{
      course_id: number;
      title: string;
      description: string | null;
      file_url: string | null;
      external_link: string | null;
      material_type: MaterialType;
      topic: string | null;
    }>
  ): Promise<StudyMaterial | null> {
    const fields: string[] = [];
    const values: unknown[] = [];
    const allowedFields = [
      'course_id',
      'title',
      'description',
      'file_url',
      'external_link',
      'material_type',
      'topic',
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
      `UPDATE study_materials SET ${fields.join(', ')} WHERE id = ?`,
      values
    );
    return this.findById(id);
  },

  async delete(id: number): Promise<boolean> {
    const [result] = await pool.query<ResultSetHeader>(
      'DELETE FROM study_materials WHERE id = ?',
      [id]
    );
    return result.affectedRows > 0;
  },

  async findByStudentCourses(studentId: number): Promise<StudyMaterial[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT m.*, c.title as course_title, u.full_name as uploaded_by_name
      FROM study_materials m
      JOIN courses c ON m.course_id = c.id
      JOIN users u ON m.uploaded_by = u.id
      JOIN course_enrollments ce ON ce.course_id = c.id
      WHERE ce.student_id = ?
      ORDER BY m.created_at DESC`,
      [studentId]
    );
    return rows as StudyMaterial[];
  },
};
