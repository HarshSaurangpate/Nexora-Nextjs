import { execute, queryOne, queryRows } from '@/lib/db/pool';
import { ensureCourseStandardsSchema } from '@/features/courses/course.schema';
import { MaterialType, StudyMaterial } from '@/types';

export const materialRepository = {
  async findByCourse(courseId: number): Promise<StudyMaterial[]> {
    return queryRows<StudyMaterial>(
      `SELECT m.*, c.title AS course_title, u.full_name AS uploaded_by_name
       FROM study_materials m
       JOIN courses c ON m.course_id = c.id
       JOIN users u ON m.uploaded_by = u.id
       WHERE m.course_id = $1
       ORDER BY m.created_at DESC`,
      [courseId]
    );
  },

  async findByTeacher(teacherId: number): Promise<StudyMaterial[]> {
    await ensureCourseStandardsSchema();
    return queryRows<StudyMaterial>(
      `SELECT m.*, c.title AS course_title, u.full_name AS uploaded_by_name
       FROM study_materials m
       JOIN courses c ON m.course_id = c.id
       JOIN users u ON m.uploaded_by = u.id
       WHERE (c.teacher_id = $1 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $1))
       ORDER BY m.created_at DESC`,
      [teacherId]
    );
  },

  async findById(id: number): Promise<StudyMaterial | null> {
    return queryOne<StudyMaterial>(
      `SELECT m.*, c.title AS course_title, c.teacher_id
       FROM study_materials m
       JOIN courses c ON m.course_id = c.id
       WHERE m.id = $1`,
      [id]
    );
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
    const inserted = await queryOne<{ id: number }>(
      `INSERT INTO study_materials (course_id, title, description, file_url, external_link, material_type, topic, uploaded_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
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
    return (await this.findById(Number(inserted!.id)))!;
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
        values.push(data[field] === '' ? null : data[field]);
        fields.push(`${field} = $${values.length}`);
      }
    }
    if (fields.length === 0) return this.findById(id);

    fields.push('updated_at = NOW()');
    values.push(id);
    await execute(
      `UPDATE study_materials SET ${fields.join(', ')} WHERE id = $${values.length}`,
      values
    );
    return this.findById(id);
  },

  async delete(id: number): Promise<boolean> {
    const result = await execute('DELETE FROM study_materials WHERE id = $1', [
      id,
    ]);
    return result.rowCount > 0;
  },

  async findByStudentCourses(studentId: number): Promise<StudyMaterial[]> {
    return queryRows<StudyMaterial>(
      `SELECT m.*, c.title AS course_title, u.full_name AS uploaded_by_name
       FROM study_materials m
       JOIN courses c ON m.course_id = c.id
       JOIN users u ON m.uploaded_by = u.id
       JOIN course_enrollments ce ON ce.course_id = c.id
       WHERE ce.student_id = $1
       ORDER BY m.created_at DESC`,
      [studentId]
    );
  },
};
