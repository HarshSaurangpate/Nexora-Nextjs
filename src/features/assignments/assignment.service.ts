import { AppError } from '@/lib/api/error-handler';
import { courseRepository } from '@/features/courses/course.repository';
import { notificationRepository } from '@/features/notifications/notification.repository';
import { JwtUserPayload } from '@/types';
import { assignmentRepository } from './assignment.repository';

export const assignmentService = {
  async getCourseSubjects(
    courseId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>
  ) {
    const course = await courseRepository.findById(courseId);
    if (!course) throw new AppError('Course not found', 404);

    if (
      user.role === 'teacher' &&
      !(await courseRepository.isTeacherAssigned(courseId, user.id))
    ) {
      throw new AppError('You are not authorized to access subjects for this course', 403);
    }

    if (user.role === 'student') {
      const enrolled = await courseRepository.isEnrolled(courseId, user.id);
      if (!enrolled) {
        throw new AppError(
          'Please enroll in this course to view its subjects',
          403
        );
      }
    }

    const subjects = await assignmentRepository.getSubjectsWithStats(
      courseId,
      user
    );
    return {
      course: {
        id: course.id,
        title: course.title,
        course_code: course.course_code ?? null,
        category: course.category ?? null,
      },
      subjects,
    };
  },

  async getAssignments(user: Pick<JwtUserPayload, 'id' | 'role'>) {
    if (user.role === 'teacher') {
      return assignmentRepository.findByTeacher(user.id);
    }
    return assignmentRepository.findByStudent(user.id);
  },

  async getAssignmentById(
    id: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>
  ) {
    const assignment = await assignmentRepository.findById(id);
    if (!assignment) throw new AppError('Assignment not found', 404);

    if (
      user.role === 'teacher' &&
      assignment.teacher_id !== user.id &&
      !(await courseRepository.isTeacherAssigned(assignment.course_id, user.id))
    ) {
      throw new AppError('Access denied', 403);
    }
    if (user.role === 'student') {
      const isEnrolled = await courseRepository.isEnrolled(
        assignment.course_id,
        user.id
      );
      if (!isEnrolled) {
        throw new AppError(
          'Access denied. You are not enrolled in this course.',
          403
        );
      }
    }
    return assignment;
  },

  async createAssignment(
    data: {
      course_id: number;
      title: string;
      description?: string | null;
      instructions?: string | null;
      attachment_url?: string | null;
      due_date?: string | null;
      max_marks?: number;
      allow_late_submission?: boolean;
    },
    teacherId: number
  ) {
    const course = await courseRepository.findById(data.course_id);
    if (!course) throw new AppError('Course not found', 404);
    if (!(await courseRepository.isTeacherAssigned(data.course_id, teacherId))) {
      throw new AppError(
        'You can only create assignments for your own courses',
        403
      );
    }
    const created = await assignmentRepository.create(data);
    await notificationRepository.createForCourseStudents(data.course_id, {
      title: `New Assignment: ${created.title}`,
      message: `A new assignment has been posted in ${course.title}.`,
      type: 'assignment',
      reference_id: created.id,
      reference_type: 'assignment',
    });
    return created;
  },

  async updateAssignment(
    id: number,
    data: Partial<{
      title: string;
      description: string | null;
      instructions: string | null;
      attachment_url: string | null;
      due_date: string | null;
      max_marks: number;
      allow_late_submission: boolean;
    }>,
    teacherId: number
  ) {
    const assignment = await assignmentRepository.findById(id);
    if (!assignment) throw new AppError('Assignment not found', 404);
    if (
      assignment.teacher_id !== teacherId &&
      !(await courseRepository.isTeacherAssigned(assignment.course_id, teacherId))
    ) {
      throw new AppError('Access denied', 403);
    }
    return assignmentRepository.update(id, data);
  },

  async deleteAssignment(id: number, teacherId: number) {
    const assignment = await assignmentRepository.findById(id);
    if (!assignment) throw new AppError('Assignment not found', 404);
    if (
      assignment.teacher_id !== teacherId &&
      !(await courseRepository.isTeacherAssigned(assignment.course_id, teacherId))
    ) {
      throw new AppError('Access denied', 403);
    }
    return assignmentRepository.delete(id);
  },

  async submitAssignment(
    assignmentId: number,
    studentId: number,
    fileUrl: string | null,
    submissionText?: string | null
  ) {
    if (!fileUrl && (!submissionText || !submissionText.trim())) {
      throw new AppError(
        'Please attach a file or enter submission notes',
        400
      );
    }

    const assignment = await assignmentRepository.findById(assignmentId);
    if (!assignment) throw new AppError('Assignment not found', 404);

    const isEnrolled = await courseRepository.isEnrolled(
      assignment.course_id,
      studentId
    );
    if (!isEnrolled) {
      throw new AppError('You are not enrolled in this course', 403);
    }

    const existing = await assignmentRepository.getStudentSubmission(
      assignmentId,
      studentId
    );
    if (existing) {
      throw new AppError('You have already submitted this assignment', 409);
    }

    if (
      assignment.due_date &&
      new Date() > new Date(assignment.due_date) &&
      !assignment.allow_late_submission
    ) {
      throw new AppError('Submission deadline has passed', 400);
    }

    return assignmentRepository.createSubmission({
      assignment_id: assignmentId,
      student_id: studentId,
      file_url: fileUrl,
      submission_text: submissionText?.trim() || null,
    });
  },

  async getSubmissions(assignmentId: number, teacherId: number) {
    const assignment = await assignmentRepository.findById(assignmentId);
    if (!assignment) throw new AppError('Assignment not found', 404);
    if (
      assignment.teacher_id !== teacherId &&
      !(await courseRepository.isTeacherAssigned(assignment.course_id, teacherId))
    ) {
      throw new AppError('Access denied', 403);
    }
    return assignmentRepository.getSubmissions(assignmentId);
  },

  async evaluateSubmission(
    submissionId: number,
    marks: number,
    feedback: string | null | undefined,
    teacherId: number
  ) {
    const submission = await assignmentRepository.getSubmissionById(submissionId);
    if (!submission) throw new AppError('Submission not found', 404);
    if (
      submission.teacher_id !== teacherId &&
      !(await courseRepository.isTeacherAssigned(
        submission.course_id ?? 0,
        teacherId
      ))
    ) {
      throw new AppError('Access denied', 403);
    }
    const maxMarks = submission.max_marks ?? 100;
    if (marks > maxMarks) {
      throw new AppError(
        `Marks cannot exceed maximum marks (${maxMarks})`,
        400
      );
    }

    const evaluated = await assignmentRepository.evaluateSubmission(
      submissionId,
      marks,
      feedback
    );
    await notificationRepository.create({
      user_id: submission.student_id,
      title: `Assignment Evaluated: ${submission.assignment_title}`,
      message: `You scored ${marks}/${maxMarks}.`,
      type: 'grade',
      reference_id: submission.assignment_id,
      reference_type: 'assignment',
    });
    return evaluated;
  },

  async getStudentSubmissions(studentId: number) {
    return assignmentRepository.getStudentSubmissions(studentId);
  },

  async getTeacherPendingSubmissions(teacherId: number) {
    return assignmentRepository.getTeacherPendingSubmissions(teacherId);
  },

  async getAllTeacherSubmissions(
    teacherId: number,
    filters: { course_id?: string; assignment_id?: string; status?: string }
  ) {
    return assignmentRepository.getAllTeacherSubmissions(teacherId, filters);
  },
};
