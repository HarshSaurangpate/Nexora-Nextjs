import { AppError } from '@/lib/api/error-handler';
import { courseRepository } from '@/features/courses/course.repository';
import { notificationRepository } from '@/features/notifications/notification.repository';
import {
  AssignmentStatus,
  EvaluationStatus,
  JwtUserPayload,
} from '@/types';
import { assignmentRepository } from './assignment.repository';

export interface UploadedAttachmentInput {
  file_url: string;
  original_filename: string;
  mime_type?: string | null;
  file_size?: number | null;
  uploaded_by?: number | null;
}

export interface SubmissionFileMeta {
  original_filename?: string | null;
  mime_type?: string | null;
  file_size?: number | null;
}

async function verifyTeacherCourseAccess(
  courseId: number,
  teacherId: number,
  courseTeacherId?: number | null
) {
  if (courseTeacherId && courseTeacherId === teacherId) return;
  const assigned = await courseRepository.isTeacherAssigned(courseId, teacherId);
  if (!assigned) {
    throw new AppError('Access denied', 403);
  }
}

export const assignmentService = {
  async getCourseSubjects(
    courseId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>
  ) {
    const course = await courseRepository.findById(courseId);
    if (!course) throw new AppError('Course not found', 404);

    if (user.role === 'teacher') {
      await verifyTeacherCourseAccess(courseId, user.id, course.teacher_id);
    } else if (user.role === 'student') {
      const enrolled = await courseRepository.isEnrolled(courseId, user.id);
      if (!enrolled) {
        throw new AppError(
          'Please enroll in this course to view its subjects',
          403
        );
      }
    } else {
      throw new AppError('Access denied', 403);
    }

    const subjects = await assignmentRepository.getSubjectsWithStats(
      courseId,
      {
        id: user.id,
        role: user.role,
      },
      course.student_count !== undefined ? Number(course.student_count) : undefined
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

  async getTeacherSubjectAssignments(
    subjectId: number,
    teacherId: number,
    includeArchived = false
  ) {
    const subject = await assignmentRepository.findSubjectById(subjectId);
    if (!subject) throw new AppError('Subject not found', 404);

    await verifyTeacherCourseAccess(
      subject.course_id,
      teacherId,
      subject.teacher_id
    );

    const assignments = await assignmentRepository.findBySubjectForTeacher(
      subjectId,
      includeArchived
    );
    return { subject, assignments };
  },

  async getStudentSubjectAssignments(subjectId: number, studentId: number) {
    const subject = await assignmentRepository.findSubjectById(subjectId);
    if (!subject) throw new AppError('Subject not found', 404);

    const enrolled = await courseRepository.isEnrolled(
      subject.course_id,
      studentId
    );
    if (!enrolled) {
      throw new AppError(
        'Access denied. You are not enrolled in this course.',
        403
      );
    }

    const assignments = await assignmentRepository.findBySubjectForStudent(
      subjectId,
      studentId
    );
    return { subject, assignments };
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

    if (user.role === 'teacher') {
      await verifyTeacherCourseAccess(
        assignment.course_id,
        user.id,
        assignment.teacher_id
      );
      return assignment;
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
      if (assignment.status === 'draft' || assignment.status === 'archived') {
        throw new AppError('This assignment is not published yet', 404);
      }
      const submission = await assignmentRepository.getStudentSubmission(
        id,
        user.id
      );
      return {
        ...assignment,
        submission,
        submission_id: submission?.id ?? null,
        submission_status: submission?.status ?? null,
        marks: submission?.marks ?? null,
        feedback: submission?.feedback ?? null,
        incomplete_reason: submission?.incomplete_reason ?? null,
        is_late: submission?.is_late ?? false,
        allow_resubmit: submission?.allow_resubmit ?? false,
        current_version: submission?.current_version ?? null,
        submitted_at: submission?.submitted_at ?? null,
      };
    }

    return assignment;
  },

  async createAssignment(
    data: {
      course_id: number;
      module_id?: number | null;
      title: string;
      description?: string | null;
      instructions?: string | null;
      attachment_url?: string | null;
      due_date?: string | null;
      max_marks?: number;
      allowed_file_types?: string[] | null;
      max_file_size_mb?: number;
      allow_late_submission?: boolean;
      allow_resubmission?: boolean;
      status?: 'draft' | 'published' | 'closed';
    },
    teacherId: number,
    attachments?: UploadedAttachmentInput[]
  ) {
    const course = await courseRepository.findById(data.course_id);
    if (!course) throw new AppError('Course not found', 404);
    if (!(await courseRepository.isTeacherAssigned(data.course_id, teacherId))) {
      throw new AppError(
        'You can only create assignments for your own courses',
        403
      );
    }

    if (data.module_id) {
      const subject = await assignmentRepository.findSubjectById(data.module_id);
      if (!subject || subject.course_id !== data.course_id) {
        throw new AppError(
          'Selected subject does not belong to this course',
          400
        );
      }
    }

    const status = data.status ?? 'published';
    const created = await assignmentRepository.create({
      ...data,
      created_by: teacherId,
      status,
      attachments:
        attachments && attachments.length > 0
          ? attachments
          : data.attachment_url
            ? [
                {
                  file_url: data.attachment_url,
                  original_filename:
                    data.attachment_url.split('/').pop() || 'attachment',
                  uploaded_by: teacherId,
                },
              ]
            : undefined,
    });

    if (status === 'published') {
      await notificationRepository.createForCourseStudents(data.course_id, {
        title: `New Assignment: ${created.title}`,
        message: `A new assignment has been posted in ${course.title}.`,
        type: 'assignment',
        reference_id: created.id,
        reference_type: 'assignment',
      });
    }

    return created;
  },

  async updateAssignment(
    id: number,
    data: Partial<{
      module_id: number | null;
      title: string;
      description: string | null;
      instructions: string | null;
      attachment_url: string | null;
      due_date: string | null;
      max_marks: number;
      allowed_file_types: string[] | null;
      max_file_size_mb: number;
      allow_late_submission: boolean;
      allow_resubmission: boolean;
      status: AssignmentStatus;
    }>,
    teacherId: number,
    attachments?: UploadedAttachmentInput[],
    removeAttachmentIds?: number[]
  ) {
    const assignment = await assignmentRepository.findById(id);
    if (!assignment) throw new AppError('Assignment not found', 404);
    await verifyTeacherCourseAccess(
      assignment.course_id,
      teacherId,
      assignment.teacher_id
    );

    if (data.module_id) {
      const subject = await assignmentRepository.findSubjectById(data.module_id);
      if (!subject || subject.course_id !== assignment.course_id) {
        throw new AppError(
          'Selected subject does not belong to this course',
          400
        );
      }
    }

    const wasDraft = assignment.status === 'draft';
    const willPublish = wasDraft && data.status === 'published';

    const updated = await assignmentRepository.update(
      id,
      willPublish ? { ...data, published_at: new Date() } : data,
      attachments,
      removeAttachmentIds
    );

    if (willPublish && updated) {
      await notificationRepository.createForCourseStudents(
        assignment.course_id,
        {
          title: `New Assignment: ${updated.title}`,
          message: `A new assignment has been published in ${assignment.course_title ?? 'your course'}.`,
          type: 'assignment',
          reference_id: updated.id,
          reference_type: 'assignment',
        }
      );
    }

    return updated;
  },

  async publishAssignment(id: number, teacherId: number) {
    const assignment = await assignmentRepository.findById(id);
    if (!assignment) throw new AppError('Assignment not found', 404);
    await verifyTeacherCourseAccess(
      assignment.course_id,
      teacherId,
      assignment.teacher_id
    );

    const wasNotPublished = assignment.status !== 'published';
    const updated = await assignmentRepository.setStatus(id, 'published');

    if (wasNotPublished && updated) {
      await notificationRepository.createForCourseStudents(
        assignment.course_id,
        {
          title: `Assignment Published: ${updated.title}`,
          message: `An assignment is now available in ${assignment.course_title ?? 'your course'}.`,
          type: 'assignment',
          reference_id: updated.id,
          reference_type: 'assignment',
        }
      );
    }
    return updated;
  },

  async closeAssignment(id: number, teacherId: number) {
    const assignment = await assignmentRepository.findById(id);
    if (!assignment) throw new AppError('Assignment not found', 404);
    await verifyTeacherCourseAccess(
      assignment.course_id,
      teacherId,
      assignment.teacher_id
    );
    return assignmentRepository.setStatus(id, 'closed');
  },

  async archiveAssignment(id: number, teacherId: number) {
    const assignment = await assignmentRepository.findById(id);
    if (!assignment) throw new AppError('Assignment not found', 404);
    await verifyTeacherCourseAccess(
      assignment.course_id,
      teacherId,
      assignment.teacher_id
    );
    return assignmentRepository.setStatus(id, 'archived');
  },

  async deleteAssignment(id: number, teacherId: number) {
    const assignment = await assignmentRepository.findById(id);
    if (!assignment) throw new AppError('Assignment not found', 404);
    await verifyTeacherCourseAccess(
      assignment.course_id,
      teacherId,
      assignment.teacher_id
    );

    if (typeof assignmentRepository.hasSubmissions === 'function') {
      const hasSubs = await assignmentRepository.hasSubmissions(id);
      if (hasSubs) {
        throw new AppError(
          'Cannot delete an assignment with existing student submissions. Archive it instead to preserve academic records.',
          409
        );
      }
    }

    return assignmentRepository.delete(id);
  },

  async submitAssignment(
    assignmentId: number,
    studentId: number,
    fileUrl: string | null,
    submissionText?: string | null,
    fileMeta?: SubmissionFileMeta
  ) {
    if (!fileUrl && (!submissionText || !submissionText.trim())) {
      throw new AppError(
        'Please attach a file or enter submission notes',
        400
      );
    }

    const assignment = await assignmentRepository.findById(assignmentId);
    if (!assignment) throw new AppError('Assignment not found', 404);

    if (assignment.status === 'draft' || assignment.status === 'archived') {
      throw new AppError('This assignment is not accepting submissions', 403);
    }
    if (assignment.status === 'closed') {
      throw new AppError('This assignment has been closed by your teacher', 400);
    }

    const isEnrolled = await courseRepository.isEnrolled(
      assignment.course_id,
      studentId
    );
    if (!isEnrolled) {
      throw new AppError('You are not enrolled in this course', 403);
    }

    const isLate = Boolean(
      assignment.due_date && new Date() > new Date(assignment.due_date)
    );
    if (isLate && !assignment.allow_late_submission) {
      throw new AppError('Submission deadline has passed', 400);
    }

    const existing = await assignmentRepository.getStudentSubmission(
      assignmentId,
      studentId
    );

    if (existing) {
      const canResubmit =
        Boolean(existing.allow_resubmit) ||
        (Boolean(assignment.allow_resubmission ?? true) &&
          existing.status !== 'evaluated');

      if (!canResubmit) {
        if (existing.status === 'evaluated') {
          throw new AppError(
            'This assignment has already been evaluated. Resubmission requires teacher reopening.',
            409
          );
        }
        throw new AppError('You have already submitted this assignment', 409);
      }

      const updated = await assignmentRepository.resubmitSubmission(
        existing.id,
        {
          file_url: fileUrl ?? existing.file_url,
          original_filename:
            fileMeta?.original_filename ?? existing.original_filename ?? null,
          mime_type: fileMeta?.mime_type ?? existing.mime_type ?? null,
          file_size: fileMeta?.file_size ?? existing.file_size ?? null,
          submission_text: submissionText?.trim() || null,
          is_late: isLate,
        }
      );

      try {
        const teacherIds =
          typeof assignmentRepository.getCourseTeacherIds === 'function'
            ? await assignmentRepository.getCourseTeacherIds(assignment.course_id)
            : assignment.teacher_id
              ? [assignment.teacher_id]
              : [];
        for (const tid of teacherIds) {
          await notificationRepository.create({
            user_id: tid,
            title: `Resubmission Received: ${assignment.title}`,
            message: `A student submitted Version ${updated.current_version ?? 2}.`,
            type: 'assignment',
            reference_id: assignmentId,
            reference_type: 'assignment',
          });
        }
      } catch {
        // Notification failure should not fail student submission
      }

      return updated;
    }

    const created = await assignmentRepository.createSubmission({
      assignment_id: assignmentId,
      student_id: studentId,
      file_url: fileUrl,
      original_filename: fileMeta?.original_filename ?? null,
      mime_type: fileMeta?.mime_type ?? null,
      file_size: fileMeta?.file_size ?? null,
      submission_text: submissionText?.trim() || null,
      is_late: isLate,
    });

    try {
      const teacherIds =
        typeof assignmentRepository.getCourseTeacherIds === 'function'
          ? await assignmentRepository.getCourseTeacherIds(assignment.course_id)
          : assignment.teacher_id
            ? [assignment.teacher_id]
            : [];
      for (const tid of teacherIds) {
        await notificationRepository.create({
          user_id: tid,
          title: `New Submission: ${assignment.title}`,
          message: `A student has submitted their assignment${isLate ? ' (Late)' : ''}.`,
          type: 'assignment',
          reference_id: assignmentId,
          reference_type: 'assignment',
        });
      }
    } catch {
      // Notification failure should not fail student submission
    }

    return created;
  },

  async getSubmissions(assignmentId: number, teacherId: number) {
    const assignment = await assignmentRepository.findById(assignmentId);
    if (!assignment) throw new AppError('Assignment not found', 404);
    await verifyTeacherCourseAccess(
      assignment.course_id,
      teacherId,
      assignment.teacher_id
    );
    return assignmentRepository.getSubmissions(assignmentId);
  },

  async getAssignmentRoster(assignmentId: number, teacherId: number) {
    const assignment = await assignmentRepository.findById(assignmentId);
    if (!assignment) throw new AppError('Assignment not found', 404);
    await verifyTeacherCourseAccess(
      assignment.course_id,
      teacherId,
      assignment.teacher_id
    );

    const roster = await assignmentRepository.getAssignmentRosterWithSubmissions(
      assignmentId,
      assignment.course_id
    );

    const stats = {
      total_students: roster.length,
      submitted_count: roster.filter((r) => r.submission !== null).length,
      not_submitted_count: roster.filter((r) => r.submission === null).length,
      pending_evaluation_count: roster.filter(
        (r) =>
          r.submission &&
          (r.submission.status === 'submitted' ||
            r.submission.status === 'under_evaluation')
      ).length,
      evaluated_count: roster.filter(
        (r) => r.submission && r.submission.status === 'evaluated'
      ).length,
      incomplete_count: roster.filter(
        (r) =>
          r.submission &&
          (r.submission.status === 'incomplete' ||
            r.submission.status === 'needs_resubmission')
      ).length,
      late_count: roster.filter((r) => r.submission && Boolean(r.submission.is_late))
        .length,
    };

    return { assignment, stats, roster };
  },

  async getSubmissionDetails(
    submissionId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>
  ) {
    const submission = await assignmentRepository.getSubmissionById(submissionId);
    if (!submission) throw new AppError('Submission not found', 404);

    if (user.role === 'teacher') {
      await verifyTeacherCourseAccess(
        submission.course_id ?? 0,
        user.id,
        submission.teacher_id
      );
      return submission;
    }

    if (submission.student_id !== user.id) {
      throw new AppError('Access denied', 403);
    }
    return submission;
  },

  async evaluateSubmission(
    submissionId: number,
    marks: number | null,
    feedback: string | null | undefined,
    teacherId: number,
    options?: {
      evaluation_status?: EvaluationStatus;
      incomplete_reason?: string | null;
      allow_resubmit?: boolean;
    }
  ) {
    const submission = await assignmentRepository.getSubmissionById(submissionId);
    if (!submission) throw new AppError('Submission not found', 404);
    await verifyTeacherCourseAccess(
      submission.course_id ?? 0,
      teacherId,
      submission.teacher_id
    );

    const maxMarks = submission.max_marks ?? 100;
    const evalStatus: EvaluationStatus =
      options?.evaluation_status ?? 'evaluated';

    if (marks !== null && marks !== undefined) {
      if (marks < 0) {
        throw new AppError('Obtained marks cannot be negative', 400);
      }
      if (marks > maxMarks) {
        throw new AppError(
          `Marks cannot exceed maximum marks (${maxMarks})`,
          400
        );
      }
    } else if (evalStatus === 'evaluated') {
      throw new AppError(
        'Obtained marks are required when marking as Evaluated',
        400
      );
    }

    const evaluated = await assignmentRepository.evaluateSubmission(
      submissionId,
      marks,
      feedback,
      {
        evaluation_status: evalStatus,
        incomplete_reason: options?.incomplete_reason ?? null,
        allow_resubmit: options?.allow_resubmit,
        evaluator_id: teacherId,
        max_marks: maxMarks,
        current_version: submission.current_version ?? 1,
      }
    );

    let notifTitle = `Assignment Evaluated: ${submission.assignment_title}`;
    let notifMsg = `You scored ${marks}/${maxMarks}.`;
    if (evalStatus === 'incomplete') {
      notifTitle = `Assignment Marked Incomplete: ${submission.assignment_title}`;
      notifMsg =
        options?.incomplete_reason ||
        feedback ||
        'Your submission was marked incomplete. Please review feedback and resubmit.';
    } else if (evalStatus === 'needs_resubmission') {
      notifTitle = `Resubmission Requested: ${submission.assignment_title}`;
      notifMsg =
        options?.incomplete_reason ||
        feedback ||
        'Your teacher reopened this assignment for resubmission.';
    }

    await notificationRepository.create({
      user_id: submission.student_id,
      title: notifTitle,
      message: notifMsg,
      type: 'grade',
      reference_id: submission.assignment_id,
      reference_type: 'assignment',
    });

    return evaluated;
  },

  async requestResubmission(
    submissionId: number,
    teacherId: number,
    reason: string
  ) {
    const submission = await assignmentRepository.getSubmissionById(submissionId);
    if (!submission) throw new AppError('Submission not found', 404);
    await verifyTeacherCourseAccess(
      submission.course_id ?? 0,
      teacherId,
      submission.teacher_id
    );

    const updated = await assignmentRepository.reopenSubmissionForResubmit(
      submissionId,
      teacherId,
      reason,
      submission.max_marks ?? 100,
      submission.current_version ?? 1
    );

    await notificationRepository.create({
      user_id: submission.student_id,
      title: `Resubmission Enabled: ${submission.assignment_title}`,
      message: `Your teacher enabled resubmission: ${reason}`,
      type: 'grade',
      reference_id: submission.assignment_id,
      reference_type: 'assignment',
    });

    return updated;
  },

  async getStudentSubmissions(
    studentId: number,
    filters?: { course_id?: string; module_id?: string; status?: string }
  ) {
    return assignmentRepository.getStudentSubmissions(studentId, filters);
  },

  async getTeacherPendingSubmissions(teacherId: number) {
    return assignmentRepository.getTeacherPendingSubmissions(teacherId);
  },

  async getAllTeacherSubmissions(
    teacherId: number,
    filters: {
      course_id?: string;
      module_id?: string;
      assignment_id?: string;
      status?: string;
    }
  ) {
    return assignmentRepository.getAllTeacherSubmissions(teacherId, filters);
  },

  async authorizeAssignmentDownload(
    assignmentId: number,
    attachmentId: number | null,
    user: Pick<JwtUserPayload, 'id' | 'role'>
  ) {
    const assignment = await this.getAssignmentById(assignmentId, user);
    if (attachmentId) {
      const att = assignment.attachments?.find((a) => a.id === attachmentId);
      if (!att) throw new AppError('Attachment not found', 404);
      return {
        fileUrl: att.file_url,
        originalFilename: att.original_filename,
      };
    }

    const firstAtt = assignment.attachments?.[0];
    if (firstAtt) {
      return {
        fileUrl: firstAtt.file_url,
        originalFilename: firstAtt.original_filename,
      };
    }
    if (assignment.attachment_url) {
      return {
        fileUrl: assignment.attachment_url,
        originalFilename:
          assignment.attachment_url.split('/').pop() ||
          `assignment-${assignment.id}`,
      };
    }
    throw new AppError('No attachment file exists for this assignment', 404);
  },

  async authorizeSubmissionDownload(
    submissionId: number,
    versionNumber: number | null,
    user: Pick<JwtUserPayload, 'id' | 'role'>
  ) {
    const submission = await this.getSubmissionDetails(submissionId, user);
    if (versionNumber) {
      const ver = submission.versions?.find(
        (v) => v.version_number === versionNumber
      );
      if (!ver || !ver.file_url) {
        throw new AppError('Submission version file not found', 404);
      }
      return {
        fileUrl: ver.file_url,
        originalFilename:
          ver.original_filename ||
          ver.file_url.split('/').pop() ||
          `submission-v${versionNumber}`,
      };
    }

    if (!submission.file_url) {
      throw new AppError('No file uploaded with this submission', 404);
    }
    return {
      fileUrl: submission.file_url,
      originalFilename:
        submission.original_filename ||
        submission.file_url.split('/').pop() ||
        `submission-${submission.id}`,
    };
  },
};
