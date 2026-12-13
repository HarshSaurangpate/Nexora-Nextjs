import { queryRows } from '@/lib/db/pool';
import { withTransaction } from '@/lib/db/transaction';
import { ensureAuthRbacSchema } from '@/features/auth/rbac.schema';
import { ensureCourseStandardsSchema } from '@/features/courses/course.schema';
import { OFFICIAL_COURSE_CODES } from '@/lib/courses/official-courses';
import {
  AccountStatus,
  AdminTeacherItem,
  TeacherApprovalLogItem,
} from '@/types';

export const adminTeachersRepository = {
  async listTeachers(
    statusFilter?: AccountStatus | 'ALL'
  ): Promise<AdminTeacherItem[]> {
    await ensureAuthRbacSchema();
    await ensureCourseStandardsSchema();

    let sql = `
      SELECT u.id, u.full_name, u.email, u.role, u.account_status, u.is_email_verified,
        u.created_by, cb.full_name AS created_by_name,
        u.approved_by, ab.full_name AS approved_by_name,
        u.approved_at, u.status_reason, u.created_at
      FROM users u
      LEFT JOIN users cb ON u.created_by = cb.id
      LEFT JOIN users ab ON u.approved_by = ab.id
      WHERE u.role = 'teacher'
    `;
    const params: unknown[] = [];

    if (statusFilter && statusFilter !== 'ALL') {
      params.push(statusFilter);
      sql += ` AND u.account_status = $${params.length}`;
    }

    sql += ' ORDER BY u.created_at DESC, u.id DESC';
    const teacherRows = await queryRows<Record<string, unknown>>(sql, params);

    if (teacherRows.length === 0) return [];

    const teacherIds = teacherRows.map((r) => Number(r.id));

    const courseRows = await queryRows<{
      teacher_id: number;
      course_id: number;
      course_code: string;
      title: string;
    }>(
      `SELECT DISTINCT ct.teacher_id, c.id AS course_id, c.course_code, c.title
       FROM (
         SELECT course_id, teacher_id FROM course_teachers WHERE teacher_id = ANY($1::int[])
         UNION
         SELECT id AS course_id, teacher_id FROM courses WHERE teacher_id = ANY($1::int[])
       ) ct
       JOIN courses c ON ct.course_id = c.id
       WHERE c.course_code = ANY($2::text[])
       ORDER BY c.course_code ASC`,
      [teacherIds, [...OFFICIAL_COURSE_CODES]]
    );

    const coursesMap = new Map<
      number,
      Array<{ course_id: number; course_code: string; title: string }>
    >();
    for (const row of courseRows) {
      const tid = Number(row.teacher_id);
      const list = coursesMap.get(tid) ?? [];
      list.push({
        course_id: Number(row.course_id),
        course_code: String(row.course_code),
        title: String(row.title),
      });
      coursesMap.set(tid, list);
    }

    return teacherRows.map((r) => {
      const id = Number(r.id);
      return {
        id,
        full_name: String(r.full_name),
        email: String(r.email),
        role: 'teacher',
        account_status: (r.account_status as AccountStatus) || 'ACTIVE',
        is_email_verified: Boolean(r.is_email_verified),
        created_by: r.created_by != null ? Number(r.created_by) : null,
        created_by_name: r.created_by_name ? String(r.created_by_name) : null,
        approved_by: r.approved_by != null ? Number(r.approved_by) : null,
        approved_by_name: r.approved_by_name ? String(r.approved_by_name) : null,
        approved_at: r.approved_at ? String(r.approved_at) : null,
        status_reason: r.status_reason ? String(r.status_reason) : null,
        created_at: String(r.created_at),
        assigned_courses: coursesMap.get(id) ?? [],
      };
    });
  },

  async findTeacherById(teacherId: number): Promise<AdminTeacherItem | null> {
    const all = await this.listTeachers('ALL');
    return all.find((t) => t.id === teacherId) ?? null;
  },

  async createTeacher(data: {
    full_name: string;
    email: string;
    hashedPassword: string;
    account_status: 'ACTIVE' | 'PENDING';
    adminId: number;
    course_ids: number[];
    action: 'CREATED' | 'INVITED';
  }): Promise<AdminTeacherItem> {
    await ensureAuthRbacSchema();
    await ensureCourseStandardsSchema();

    const newTeacherId = await withTransaction(async (client) => {
      const approvedAt = data.account_status === 'ACTIVE' ? new Date() : null;
      const approvedBy = data.account_status === 'ACTIVE' ? data.adminId : null;

      const res = await client.query<{ id: number }>(
        `INSERT INTO users (
          full_name, email, password, role, is_email_verified,
          account_status, token_version, created_by, approved_by, approved_at
        ) VALUES ($1, $2, $3, 'teacher', TRUE, $4, 1, $5, $6, $7)
        RETURNING id`,
        [
          data.full_name,
          data.email,
          data.hashedPassword,
          data.account_status,
          data.adminId,
          approvedBy,
          approvedAt,
        ]
      );
      const teacherId = Number(res.rows[0].id);

      for (const cid of data.course_ids) {
        await client.query(
          `INSERT INTO course_teachers (course_id, teacher_id)
           VALUES ($1, $2)
           ON CONFLICT (course_id, teacher_id) DO NOTHING`,
          [cid, teacherId]
        );
      }

      await client.query(
        `INSERT INTO teacher_approval_logs (teacher_id, action, actor_id, details)
         VALUES ($1, $2, $3, $4)`,
        [
          teacherId,
          data.action,
          data.adminId,
          JSON.stringify({
            account_status: data.account_status,
            course_ids: data.course_ids,
          }),
        ]
      );

      return teacherId;
    });

    return (await this.findTeacherById(newTeacherId))!;
  },

  async updateTeacherStatus(data: {
    teacherId: number;
    status: AccountStatus;
    action: 'APPROVED' | 'REJECTED' | 'ACTIVATED' | 'SUSPENDED';
    actorId: number;
    reason?: string | null;
    invalidateSessions: boolean;
  }): Promise<AdminTeacherItem | null> {
    await ensureAuthRbacSchema();

    await withTransaction(async (client) => {
      const params: unknown[] = [data.status, data.reason || null];
      let setApproval = '';
      if (data.status === 'ACTIVE') {
        params.push(data.actorId);
        setApproval = `, approved_by = $${params.length}, approved_at = NOW()`;
      }
      const bumpToken = data.invalidateSessions
        ? ', token_version = token_version + 1'
        : '';

      params.push(data.teacherId);
      await client.query(
        `UPDATE users
         SET account_status = $1, status_reason = $2${setApproval}${bumpToken}, updated_at = NOW()
         WHERE id = $${params.length} AND role = 'teacher'`,
        params
      );

      await client.query(
        `INSERT INTO teacher_approval_logs (teacher_id, action, actor_id, reason)
         VALUES ($1, $2, $3, $4)`,
        [data.teacherId, data.action, data.actorId, data.reason || null]
      );
    });

    return this.findTeacherById(data.teacherId);
  },

  async replaceTeacherCourses(
    teacherId: number,
    courseIds: number[],
    actorId: number
  ): Promise<AdminTeacherItem | null> {
    await ensureAuthRbacSchema();
    await ensureCourseStandardsSchema();

    await withTransaction(async (client) => {
      await client.query('DELETE FROM course_teachers WHERE teacher_id = $1', [
        teacherId,
      ]);
      for (const cid of courseIds) {
        await client.query(
          `INSERT INTO course_teachers (course_id, teacher_id)
           VALUES ($1, $2)
           ON CONFLICT (course_id, teacher_id) DO NOTHING`,
          [cid, teacherId]
        );
      }
      await client.query(
        `INSERT INTO teacher_approval_logs (teacher_id, action, actor_id, details)
         VALUES ($1, 'COURSES_UPDATED', $2, $3)`,
        [teacherId, actorId, JSON.stringify({ course_ids: courseIds })]
      );
    });

    return this.findTeacherById(teacherId);
  },

  async getTeacherLogs(teacherId: number): Promise<TeacherApprovalLogItem[]> {
    await ensureAuthRbacSchema();
    const rows = await queryRows<Record<string, unknown>>(
      `SELECT l.*, u.full_name AS actor_name
       FROM teacher_approval_logs l
       LEFT JOIN users u ON l.actor_id = u.id
       WHERE l.teacher_id = $1
       ORDER BY l.created_at DESC, l.id DESC`,
      [teacherId]
    );
    return rows.map((r) => ({
      id: Number(r.id),
      teacher_id: Number(r.teacher_id),
      action: r.action as TeacherApprovalLogItem['action'],
      actor_id: r.actor_id != null ? Number(r.actor_id) : null,
      actor_name: r.actor_name ? String(r.actor_name) : null,
      reason: r.reason ? String(r.reason) : null,
      details: r.details ? String(r.details) : null,
      created_at: String(r.created_at),
    }));
  },
};
