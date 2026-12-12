import { AppError } from '@/lib/api/error-handler';
import { courseRepository } from '@/features/courses/course.repository';
import { JwtUserPayload, MaterialType } from '@/types';
import { materialRepository } from './material.repository';

export const materialService = {
  async getMaterials(user: Pick<JwtUserPayload, 'id' | 'role'>) {
    if (user.role === 'teacher') {
      return materialRepository.findByTeacher(user.id);
    }
    return materialRepository.findByStudentCourses(user.id);
  },

  async getMaterialsByCourse(
    courseId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>
  ) {
    if (user.role === 'teacher') {
      const course = await courseRepository.findById(courseId);
      if (!course) throw new AppError('Course not found', 404);
      if (!(await courseRepository.isTeacherAssigned(courseId, user.id))) {
        throw new AppError('Access denied', 403);
      }
    } else {
      const isEnrolled = await courseRepository.isEnrolled(courseId, user.id);
      if (!isEnrolled) {
        throw new AppError('Not enrolled in this course', 403);
      }
    }
    return materialRepository.findByCourse(courseId);
  },

  async createMaterial(
    data: {
      course_id: number;
      title: string;
      description?: string | null;
      file_url?: string | null;
      external_link?: string | null;
      material_type?: MaterialType;
      topic?: string | null;
    },
    teacherId: number
  ) {
    const course = await courseRepository.findById(data.course_id);
    if (!course) throw new AppError('Course not found', 404);
    if (!(await courseRepository.isTeacherAssigned(data.course_id, teacherId))) {
      throw new AppError('Access denied', 403);
    }
    return materialRepository.create({ ...data, uploaded_by: teacherId });
  },

  async updateMaterial(
    id: number,
    data: Partial<{
      course_id: number;
      title: string;
      description: string | null;
      file_url: string | null;
      external_link: string | null;
      material_type: MaterialType;
      topic: string | null;
    }>,
    teacherId: number
  ) {
    const material = await materialRepository.findById(id);
    if (!material) throw new AppError('Material not found', 404);
    if (
      material.teacher_id !== teacherId &&
      !(await courseRepository.isTeacherAssigned(material.course_id, teacherId))
    ) {
      throw new AppError('Access denied', 403);
    }
    if (data.course_id && data.course_id !== material.course_id) {
      const targetCourse = await courseRepository.findById(data.course_id);
      if (!targetCourse) throw new AppError('Course not found', 404);
      if (
        !(await courseRepository.isTeacherAssigned(data.course_id, teacherId))
      ) {
        throw new AppError('Access denied', 403);
      }
    }
    return materialRepository.update(id, data);
  },

  async deleteMaterial(id: number, teacherId: number) {
    const material = await materialRepository.findById(id);
    if (!material) throw new AppError('Material not found', 404);
    if (
      material.teacher_id !== teacherId &&
      !(await courseRepository.isTeacherAssigned(material.course_id, teacherId))
    ) {
      throw new AppError('Access denied', 403);
    }
    return materialRepository.delete(id);
  },
};
