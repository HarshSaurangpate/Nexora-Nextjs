import { AppError } from '@/lib/api/error-handler';
import { authRepository } from '@/features/auth/auth.repository';
import { courseRepository } from '@/features/courses/course.repository';
import {
  ChatMessageType,
  ChatReportReason,
  ChatReportStatus,
  JwtUserPayload,
} from '@/types';
import { detectProhibitedLanguage } from './chat.moderation';
import { chatPermissions } from './chat.permissions';
import { publishCourseChatEvent } from './chat.realtime';
import { chatRepository } from './chat.repository';

export const chatService = {
  async listUserChatCourses(user: Pick<JwtUserPayload, 'id' | 'role'>) {
    return chatRepository.getCoursesSummary(user.id, user.role);
  },

  async openCourseRoom(
    courseId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>
  ) {
    const course = await chatPermissions.verifyCourseAccess(courseId, user);
    const room = await chatRepository.getOrCreateRoom(courseId);

    const [
      { messages, hasMore },
      pinnedMessages,
      memberCount,
      onlineCount,
      activeBlock,
    ] = await Promise.all([
      chatRepository.getRoomMessages(room.id, user.id, { limit: 40 }),
      chatRepository.getPinnedMessages(room.id, user.id),
      chatRepository.getCourseMembersCount(courseId),
      chatRepository.touchPresence(room.id, user.id),
      user.role === 'student'
        ? chatPermissions.getActiveBlock(courseId, user.id)
        : Promise.resolve(null),
    ]);

    if (messages.length > 0) {
      await chatRepository.markRoomRead(
        room.id,
        user.id,
        messages[messages.length - 1].id
      );
    }

    return {
      room,
      course: {
        id: course.id,
        title: course.title,
        course_code: course.course_code,
        category: course.category,
        description: course.description,
        teacher_id: course.teacher_id,
        teacher_name: course.teacher_name,
        member_count: memberCount,
        online_count: onlineCount,
      },
      pinned_messages: pinnedMessages,
      messages,
      has_more: hasMore,
      is_blocked: Boolean(activeBlock),
      block_reason: activeBlock?.reason ?? null,
    };
  },

  async getRoomMessages(
    courseId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>,
    options: { limit?: number; beforeId?: number; afterId?: number } = {}
  ) {
    await chatPermissions.verifyCourseAccess(courseId, user);
    const room = await chatRepository.getOrCreateRoom(courseId);
    await chatRepository.touchPresence(room.id, user.id);
    return chatRepository.getRoomMessages(room.id, user.id, options);
  },

  async searchRoomMessages(
    courseId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>,
    query: string
  ) {
    await chatPermissions.verifyCourseAccess(courseId, user);
    if (!query || query.trim().length < 2) {
      return [];
    }
    const room = await chatRepository.getOrCreateRoom(courseId);
    return chatRepository.searchRoomMessages(room.id, user.id, query);
  },

  async sendMessage(
    courseId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>,
    payload: {
      message_type?: ChatMessageType;
      content?: string;
      parent_message_id?: number | null;
      code_language?: string | null;
      code_snippet?: string | null;
      resource_url?: string | null;
    }
  ) {
    await chatPermissions.verifyCourseAccess(courseId, user);
    await chatPermissions.ensureNotBlocked(courseId, user);

    const requestedType: ChatMessageType = payload.message_type || 'text';
    if (requestedType === 'announcement' && user.role !== 'teacher') {
      throw new AppError(
        'Only course teachers can post pinned announcements.',
        403
      );
    }

    const moderationCheck = detectProhibitedLanguage(
      payload.content,
      payload.code_snippet,
      payload.resource_url
    );
    if (moderationCheck.flagged) {
      await chatRepository.createModerationLog({
        courseId,
        actorId: user.id,
        targetUserId: user.id,
        action: 'profanity_blocked',
        details: `Message rejected by automated moderation (${moderationCheck.matchedTerms.length} prohibited term(s) matched).`,
      });
      throw new AppError(
        'Your message was not sent because it contains prohibited or abusive language. Please keep discussions respectful and educational.',
        400
      );
    }

    const room = await chatRepository.getOrCreateRoom(courseId);

    if (payload.parent_message_id) {
      const parent = await chatRepository.getMessageById(
        payload.parent_message_id,
        user.id
      );
      if (!parent || parent.room_id !== room.id) {
        throw new AppError(
          'Replied message was not found in this course chat.',
          404
        );
      }
    }

    const message = await chatRepository.createMessage({
      roomId: room.id,
      courseId,
      senderId: user.id,
      parentMessageId: payload.parent_message_id ?? null,
      messageType: requestedType,
      content: (payload.content || '').trim(),
      codeLanguage: payload.code_language?.trim() || null,
      codeSnippet: payload.code_snippet ?? null,
      resourceUrl: payload.resource_url?.trim() || null,
    });

    publishCourseChatEvent(courseId, {
      type: 'message:created',
      message,
    });

    return message;
  },

  async editMessage(
    messageId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>,
    payload: {
      content: string;
      code_language?: string | null;
      code_snippet?: string | null;
      resource_url?: string | null;
    }
  ) {
    const existing = await chatRepository.getMessageById(messageId, user.id);
    if (!existing) throw new AppError('Message not found', 404);

    await chatPermissions.verifyCourseAccess(existing.course_id, user);
    await chatPermissions.ensureNotBlocked(existing.course_id, user);

    if (existing.sender_id !== user.id) {
      throw new AppError('You can only edit your own messages.', 403);
    }
    if (existing.is_deleted) {
      throw new AppError('Deleted messages cannot be edited.', 400);
    }

    const moderationCheck = detectProhibitedLanguage(
      payload.content,
      payload.code_snippet,
      payload.resource_url
    );
    if (moderationCheck.flagged) {
      await chatRepository.createModerationLog({
        courseId: existing.course_id,
        actorId: user.id,
        targetUserId: user.id,
        messageId,
        action: 'profanity_blocked',
        details: 'Message edit rejected by automated moderation.',
      });
      throw new AppError(
        'Your edited message contains prohibited or abusive language and was not saved.',
        400
      );
    }

    const updated = await chatRepository.updateMessage(messageId, user.id, {
      content: payload.content.trim(),
      codeLanguage: payload.code_language?.trim() ?? null,
      codeSnippet: payload.code_snippet ?? null,
      resourceUrl: payload.resource_url?.trim() ?? null,
    });

    if (updated) {
      publishCourseChatEvent(existing.course_id, {
        type: 'message:updated',
        message: updated,
      });
    }
    return updated;
  },

  async deleteMessage(
    messageId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>
  ) {
    const existing = await chatRepository.getMessageById(messageId, user.id);
    if (!existing) throw new AppError('Message not found', 404);

    const course = await chatPermissions.verifyCourseAccess(
      existing.course_id,
      user
    );

    const isOwner = existing.sender_id === user.id;
    const isCourseTeacher =
      user.role === 'teacher' && course.teacher_id === user.id;

    if (!isOwner && !isCourseTeacher) {
      throw new AppError(
        'Access denied. You can only delete your own messages.',
        403
      );
    }

    const deleted = await chatRepository.softDeleteMessage(messageId, user.id);
    if (isCourseTeacher && !isOwner) {
      await chatRepository.createModerationLog({
        courseId: existing.course_id,
        actorId: user.id,
        targetUserId: existing.sender_id,
        messageId,
        action: 'message_deleted',
        details: 'Teacher deleted inappropriate message.',
      });
    }

    publishCourseChatEvent(existing.course_id, {
      type: 'message:deleted',
      messageId,
      courseId: existing.course_id,
    });

    return deleted;
  },

  async togglePinMessage(
    messageId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>
  ) {
    const existing = await chatRepository.getMessageById(messageId, user.id);
    if (!existing) throw new AppError('Message not found', 404);

    await chatPermissions.requireCourseTeacher(existing.course_id, user);
    if (existing.is_deleted) {
      throw new AppError('Deleted messages cannot be pinned.', 400);
    }

    const nextPinned = !existing.is_pinned;
    const updated = await chatRepository.setMessagePinned(
      messageId,
      nextPinned,
      user.id
    );

    await chatRepository.createModerationLog({
      courseId: existing.course_id,
      actorId: user.id,
      targetUserId: existing.sender_id,
      messageId,
      action: nextPinned ? 'message_pinned' : 'message_unpinned',
      details: existing.content.slice(0, 120),
    });

    if (updated) {
      publishCourseChatEvent(existing.course_id, {
        type: 'message:pinned',
        message: updated,
      });
    }
    return updated;
  },

  async acceptSolution(
    messageId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>
  ) {
    const existing = await chatRepository.getMessageById(messageId, user.id);
    if (!existing) throw new AppError('Message not found', 404);

    const course = await chatPermissions.verifyCourseAccess(
      existing.course_id,
      user
    );
    await chatPermissions.ensureNotBlocked(existing.course_id, user);

    if (existing.is_deleted) {
      throw new AppError('Deleted messages cannot be marked as a solution.', 400);
    }

    const isCourseTeacher =
      user.role === 'teacher' && course.teacher_id === user.id;
    const isParentOwner =
      existing.parent_message_id !== null &&
      existing.parent_sender_id === user.id;

    if (!isCourseTeacher && !isParentOwner) {
      throw new AppError(
        'Only the original doubt author or the assigned course teacher can mark an accepted solution.',
        403
      );
    }

    if (
      existing.parent_message_id === null &&
      existing.message_type !== 'solution' &&
      !isCourseTeacher
    ) {
      throw new AppError(
        'Only replies to a doubt or solution messages can be marked as accepted solutions.',
        400
      );
    }

    const nextAccepted = !existing.is_accepted_solution;
    const updated = await chatRepository.setMessageAcceptedSolution(
      messageId,
      nextAccepted,
      user.id
    );

    await chatRepository.createModerationLog({
      courseId: existing.course_id,
      actorId: user.id,
      targetUserId: existing.sender_id,
      messageId,
      action: nextAccepted ? 'solution_accepted' : 'solution_unaccepted',
      details: existing.content.slice(0, 120),
    });

    if (updated) {
      publishCourseChatEvent(existing.course_id, {
        type: 'message:updated',
        message: updated,
      });
    }
    return updated;
  },

  async verifySolution(
    messageId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>
  ) {
    const existing = await chatRepository.getMessageById(messageId, user.id);
    if (!existing) throw new AppError('Message not found', 404);

    await chatPermissions.requireCourseTeacher(existing.course_id, user);
    if (existing.is_deleted) {
      throw new AppError('Deleted messages cannot be verified as a solution.', 400);
    }

    const nextVerified = !existing.is_verified_solution;
    const updated = await chatRepository.setMessageVerifiedSolution(
      messageId,
      nextVerified,
      user.id
    );

    await chatRepository.createModerationLog({
      courseId: existing.course_id,
      actorId: user.id,
      targetUserId: existing.sender_id,
      messageId,
      action: nextVerified ? 'solution_verified' : 'solution_unverified',
      details: existing.content.slice(0, 120),
    });

    if (updated) {
      publishCourseChatEvent(existing.course_id, {
        type: 'message:updated',
        message: updated,
      });
    }
    return updated;
  },

  async addReaction(
    messageId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>,
    emoji: string
  ) {
    const existing = await chatRepository.getMessageById(messageId, user.id);
    if (!existing) throw new AppError('Message not found', 404);
    await chatPermissions.verifyCourseAccess(existing.course_id, user);
    await chatPermissions.ensureNotBlocked(existing.course_id, user);
    if (existing.is_deleted) {
      throw new AppError('Cannot react to a deleted message.', 400);
    }

    await chatRepository.addReaction(messageId, user.id, emoji);
    publishCourseChatEvent(existing.course_id, {
      type: 'reaction:updated',
      messageId,
      courseId: existing.course_id,
    });
    return chatRepository.getMessageById(messageId, user.id);
  },

  async removeReaction(
    messageId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>,
    emoji?: string
  ) {
    const existing = await chatRepository.getMessageById(messageId, user.id);
    if (!existing) throw new AppError('Message not found', 404);
    await chatPermissions.verifyCourseAccess(existing.course_id, user);
    await chatPermissions.ensureNotBlocked(existing.course_id, user);

    await chatRepository.removeReaction(messageId, user.id, emoji);
    publishCourseChatEvent(existing.course_id, {
      type: 'reaction:updated',
      messageId,
      courseId: existing.course_id,
    });
    return chatRepository.getMessageById(messageId, user.id);
  },

  async markRoomRead(
    courseId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>,
    lastReadMessageId?: number | null
  ) {
    await chatPermissions.verifyCourseAccess(courseId, user);
    const room = await chatRepository.getOrCreateRoom(courseId);
    await chatRepository.markRoomRead(room.id, user.id, lastReadMessageId);
    return { room_id: room.id, marked: true };
  },

  async reportMessage(
    messageId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>,
    payload: { reason: ChatReportReason; description?: string | null }
  ) {
    const existing = await chatRepository.getMessageById(messageId, user.id);
    if (!existing) throw new AppError('Message not found', 404);

    await chatPermissions.verifyCourseAccess(existing.course_id, user);
    await chatPermissions.ensureNotBlocked(existing.course_id, user);

    if (existing.sender_id === user.id) {
      throw new AppError('You cannot report your own message.', 400);
    }
    if (existing.is_deleted) {
      throw new AppError('Deleted messages cannot be reported.', 400);
    }

    try {
      const reportId = await chatRepository.createReport({
        messageId,
        courseId: existing.course_id,
        reporterId: user.id,
        reason: payload.reason,
        description: payload.description?.trim() || null,
      });
      return { id: reportId, status: 'pending' as const };
    } catch (err) {
      const dbErr = err as { code?: string };
      if (dbErr?.code === 'ER_DUP_ENTRY') {
        throw new AppError('You have already reported this message.', 409);
      }
      throw err;
    }
  },

  async getModerationReports(
    user: Pick<JwtUserPayload, 'id' | 'role'>,
    options: { courseId?: number; status?: string } = {}
  ) {
    if (user.role !== 'teacher') {
      throw new AppError('Access denied. Teacher role required.', 403);
    }
    if (options.courseId) {
      await chatPermissions.requireCourseTeacher(options.courseId, user);
    }
    return chatRepository.getReportsForTeacher(user.id, options);
  },

  async reviewModerationReport(
    reportId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>,
    payload: {
      status: Exclude<ChatReportStatus, 'pending'>;
      resolution_note?: string | null;
      delete_message?: boolean;
      block_student?: boolean;
      block_reason?: string | null;
    }
  ) {
    const report = await chatRepository.getReportById(reportId);
    if (!report) throw new AppError('Report not found', 404);

    await chatPermissions.requireCourseTeacher(report.course_id, user);

    if (payload.block_student && report.sender_id === user.id) {
      throw new AppError('Teachers cannot block themselves from chat.', 400);
    }

    const updated = await chatRepository.updateReportWithOptionalActions({
      reportId,
      courseId: report.course_id,
      messageId: report.message_id,
      senderId: report.sender_id,
      reviewerId: user.id,
      status: payload.status,
      resolutionNote: payload.resolution_note?.trim() || null,
      deleteMessage: payload.delete_message,
      blockStudent: payload.block_student,
      blockReason: payload.block_reason,
    });

    if (payload.delete_message) {
      publishCourseChatEvent(report.course_id, {
        type: 'message:deleted',
        messageId: report.message_id,
        courseId: report.course_id,
      });
    }

    if (payload.block_student) {
      publishCourseChatEvent(report.course_id, {
        type: 'moderation:block_changed',
        courseId: report.course_id,
        studentId: report.sender_id,
        blocked: true,
        reason: payload.block_reason || payload.resolution_note || null,
      });
    }

    return updated;
  },

  async blockStudent(
    user: Pick<JwtUserPayload, 'id' | 'role'>,
    payload: { courseId: number; studentId: number; reason: string }
  ) {
    await chatPermissions.requireCourseTeacher(payload.courseId, user);

    const target = await authRepository.findById(payload.studentId);
    if (!target || target.role !== 'student') {
      throw new AppError('Only enrolled students can be blocked from chat.', 400);
    }

    const enrolled = await courseRepository.isEnrolled(
      payload.courseId,
      payload.studentId
    );
    if (!enrolled) {
      throw new AppError('Student is not enrolled in this course.', 400);
    }

    const existing = await chatPermissions.getActiveBlock(
      payload.courseId,
      payload.studentId
    );
    if (existing) {
      throw new AppError(
        'This student is already blocked from this course chat.',
        409
      );
    }

    const blockRecord = await chatRepository.blockStudent({
      courseId: payload.courseId,
      studentId: payload.studentId,
      teacherId: user.id,
      reason: payload.reason.trim(),
    });

    publishCourseChatEvent(payload.courseId, {
      type: 'moderation:block_changed',
      courseId: payload.courseId,
      studentId: payload.studentId,
      blocked: true,
      reason: payload.reason.trim(),
    });

    return blockRecord;
  },

  async unblockStudent(
    blockId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>
  ) {
    const block = await chatRepository.getBlockById(blockId);
    if (!block) throw new AppError('Block record not found', 404);

    await chatPermissions.requireCourseTeacher(block.course_id, user);
    if (!block.is_active) {
      throw new AppError('This student is already unblocked.', 400);
    }

    const updated = await chatRepository.unblockStudentById(
      blockId,
      block.course_id,
      block.student_id,
      user.id
    );

    publishCourseChatEvent(block.course_id, {
      type: 'moderation:block_changed',
      courseId: block.course_id,
      studentId: block.student_id,
      blocked: false,
    });

    return updated;
  },

  async getBlockedUsers(
    user: Pick<JwtUserPayload, 'id' | 'role'>,
    options: { courseId?: number; includeHistory?: boolean } = {}
  ) {
    if (user.role !== 'teacher') {
      throw new AppError('Access denied. Teacher role required.', 403);
    }
    if (options.courseId) {
      await chatPermissions.requireCourseTeacher(options.courseId, user);
    }
    return chatRepository.getBlockedUsersForTeacher(
      user.id,
      options.courseId,
      options.includeHistory
    );
  },

  async getModerationLogs(
    user: Pick<JwtUserPayload, 'id' | 'role'>,
    courseId?: number
  ) {
    if (user.role !== 'teacher') {
      throw new AppError('Access denied. Teacher role required.', 403);
    }
    if (courseId) {
      await chatPermissions.requireCourseTeacher(courseId, user);
    }
    return chatRepository.getModerationLogsForTeacher(user.id, courseId);
  },
};
