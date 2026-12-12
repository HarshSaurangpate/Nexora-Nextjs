import type { UserRole } from './index';

export type ChatMessageType =
  | 'text'
  | 'code'
  | 'question'
  | 'solution'
  | 'resource'
  | 'announcement';

export type ChatReportReason =
  | 'abusive_language'
  | 'harassment'
  | 'spam'
  | 'inappropriate_content'
  | 'misinformation'
  | 'other';

export type ChatReportStatus =
  | 'pending'
  | 'under_review'
  | 'resolved'
  | 'rejected';

export interface ChatRoom {
  id: number;
  course_id: number;
  created_at: string;
  updated_at?: string;
}

export interface ChatCourseSummary {
  course_id: number;
  room_id: number | null;
  title: string;
  course_code: string;
  category: string | null;
  thumbnail_url: string | null;
  teacher_id: number;
  teacher_name: string;
  member_count: number;
  online_count: number;
  unread_count: number;
  last_message_id: number | null;
  last_message_preview: string | null;
  last_message_sender: string | null;
  last_message_at: string | null;
  is_blocked: boolean;
  block_reason: string | null;
  pending_reports_count?: number;
}

export interface ChatReactionSummary {
  emoji: string;
  count: number;
  reacted_by_me: boolean;
}

export interface ChatReplyPreview {
  id: number;
  sender_name: string;
  content: string;
  is_deleted: boolean;
}

export interface ChatMessageItem {
  id: number;
  room_id: number;
  course_id: number;
  sender_id: number;
  sender_name: string;
  sender_role: UserRole;
  sender_avatar_url: string | null;
  parent_message_id: number | null;
  parent_sender_id?: number | null;
  reply_preview: ChatReplyPreview | null;
  message_type: ChatMessageType;
  content: string;
  code_language: string | null;
  code_snippet: string | null;
  resource_url: string | null;
  is_edited: boolean;
  edited_at: string | null;
  is_deleted: boolean;
  is_pinned: boolean;
  pinned_by: number | null;
  pinned_at: string | null;
  is_accepted_solution: boolean;
  accepted_by: number | null;
  accepted_by_name?: string | null;
  accepted_at: string | null;
  is_verified_solution: boolean;
  verified_by: number | null;
  verified_by_name?: string | null;
  verified_at: string | null;
  reactions: ChatReactionSummary[];
  created_at: string;
  updated_at?: string;
}

export interface ChatReportItem {
  id: number;
  message_id: number;
  course_id: number;
  course_code?: string;
  course_title?: string;
  reporter_id: number;
  reporter_name: string;
  sender_id: number;
  sender_name: string;
  message_content: string;
  message_is_deleted: boolean | number;
  reason: ChatReportReason;
  description: string | null;
  status: ChatReportStatus;
  reviewed_by: number | null;
  reviewer_name?: string | null;
  resolution_note: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface ChatBlockedUserItem {
  id: number;
  course_id: number;
  course_code?: string;
  course_title?: string;
  student_id: number;
  student_name: string;
  student_email: string;
  teacher_id: number | null;
  teacher_name?: string | null;
  reason: string;
  is_active: boolean | number;
  blocked_at: string;
  unblocked_at: string | null;
  unblocked_by: number | null;
}

export interface ChatModerationLogItem {
  id: number;
  course_id: number;
  actor_id: number | null;
  actor_name?: string | null;
  target_user_id: number | null;
  target_user_name?: string | null;
  message_id: number | null;
  action: string;
  details: string | null;
  created_at: string;
}

export type ChatRealtimeEvent =
  | { type: 'message:created'; message: ChatMessageItem }
  | { type: 'message:updated'; message: ChatMessageItem }
  | { type: 'message:deleted'; messageId: number; courseId: number }
  | { type: 'message:pinned'; message: ChatMessageItem }
  | {
      type: 'reaction:updated';
      messageId: number;
      courseId: number;
    }
  | {
      type: 'moderation:block_changed';
      courseId: number;
      studentId: number;
      blocked: boolean;
      reason?: string | null;
    }
  | { type: 'presence:update'; courseId: number; onlineCount: number }
  | { type: 'connected'; courseId: number; roomId: number; timestamp: string };
