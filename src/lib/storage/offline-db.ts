'use client';

import Dexie, { Table } from 'dexie';
import {
  Course,
  CourseModule,
  QuestionBankItem,
  QuestionBankStats,
  QuestionBankSubjectItem,
  QuestionSetItem,
  StudyMaterial,
} from '@/types';

export interface OfflineCourseEntry {
  key: string;
  userId: number;
  scope: string;
  data: Course[];
  updatedAt: number;
  expiresAt: number;
}

export interface OfflineModuleEntry {
  key: string;
  userId: number;
  courseId: number;
  data: CourseModule[];
  updatedAt: number;
  expiresAt: number;
}

export interface QuestionBankCachePayload {
  course: {
    id: number;
    title: string;
    course_code: string;
    category: string | null;
  };
  subjects?: QuestionBankSubjectItem[];
  questions: QuestionBankItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  stats: QuestionBankStats;
  topics: string[];
  questionSets: QuestionSetItem[];
}

export interface OfflineQuestionBankEntry {
  key: string;
  userId: number;
  courseId: number;
  filterHash: string;
  data: QuestionBankCachePayload;
  updatedAt: number;
  expiresAt: number;
}

export interface OfflineMaterialsEntry {
  key: string;
  userId: number;
  scope: string;
  data: StudyMaterial[];
  accessedAt: number;
  expiresAt: number;
}

export interface OfflineDashboardEntry {
  key: string;
  userId: number;
  role: 'student' | 'teacher';
  courseId: number;
  data: Record<string, unknown>;
  updatedAt: number;
  expiresAt: number;
}

export const OFFLINE_TTL = {
  COURSES_MS: 30 * 60 * 1000,
  MODULES_MS: 60 * 60 * 1000,
  QUESTION_BANK_MS: 15 * 60 * 1000,
  MATERIALS_MS: 60 * 60 * 1000,
  DASHBOARD_MS: 10 * 60 * 1000,
} as const;

const MAX_QB_ENTRIES_PER_USER = 40;
const MAX_MATERIAL_ENTRIES_PER_USER = 20;

class NexoraOfflineDatabase extends Dexie {
  courses!: Table<OfflineCourseEntry, string>;
  courseModules!: Table<OfflineModuleEntry, string>;
  questionBankPages!: Table<OfflineQuestionBankEntry, string>;
  learningMaterials!: Table<OfflineMaterialsEntry, string>;
  dashboardSnapshots!: Table<OfflineDashboardEntry, string>;

  constructor() {
    super('nexora_offline_v1');
    this.version(1).stores({
      courses: 'key, userId, expiresAt',
      courseModules: 'key, userId, courseId, expiresAt',
      questionBankPages: 'key, userId, courseId, expiresAt, updatedAt',
      learningMaterials: 'key, userId, expiresAt, accessedAt',
      dashboardSnapshots: 'key, userId, role, courseId, expiresAt',
    });
  }
}

let dbInstance: NexoraOfflineDatabase | null = null;

function isIndexedDbSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function getDb(): NexoraOfflineDatabase | null {
  if (!isIndexedDbSupported()) return null;
  if (!dbInstance) {
    dbInstance = new NexoraOfflineDatabase();
  }
  return dbInstance;
}

async function runSafely<T>(fn: (db: NexoraOfflineDatabase) => Promise<T>, fallback: T): Promise<T> {
  const db = getDb();
  if (!db) return fallback;
  try {
    return await fn(db);
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'VersionError' || name === 'InvalidStateError' || name === 'DatabaseClosedError') {
      try {
        db.close();
        await db.delete();
        dbInstance = new NexoraOfflineDatabase();
      } catch {
        // Ignore recovery errors in restricted browsing modes
      }
    }
    return fallback;
  }
}

function isOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

export const offlineStore = {
  async getCourses(userId: number, scope: string): Promise<Course[] | null> {
    return runSafely(async (db) => {
      const key = `${userId}:${scope}`;
      const entry = await db.courses.get(key);
      if (!entry || entry.userId !== userId) return null;
      if (Date.now() > entry.expiresAt && isOnline()) {
        await db.courses.delete(key);
        return null;
      }
      return entry.data;
    }, null);
  },

  async saveCourses(userId: number, scope: string, data: Course[], ttlMs = OFFLINE_TTL.COURSES_MS): Promise<void> {
    await runSafely(async (db) => {
      const now = Date.now();
      await db.courses.put({
        key: `${userId}:${scope}`,
        userId,
        scope,
        data,
        updatedAt: now,
        expiresAt: now + ttlMs,
      });
    }, undefined);
  },

  async getCourseModules(userId: number, courseId: number): Promise<CourseModule[] | null> {
    return runSafely(async (db) => {
      const key = `${userId}:${courseId}`;
      const entry = await db.courseModules.get(key);
      if (!entry || entry.userId !== userId) return null;
      if (Date.now() > entry.expiresAt && isOnline()) {
        await db.courseModules.delete(key);
        return null;
      }
      return entry.data;
    }, null);
  },

  async saveCourseModules(
    userId: number,
    courseId: number,
    data: CourseModule[],
    ttlMs = OFFLINE_TTL.MODULES_MS
  ): Promise<void> {
    await runSafely(async (db) => {
      const now = Date.now();
      await db.courseModules.put({
        key: `${userId}:${courseId}`,
        userId,
        courseId,
        data,
        updatedAt: now,
        expiresAt: now + ttlMs,
      });
    }, undefined);
  },

  async getQuestionBankPage(
    userId: number,
    courseId: number,
    filterHash: string
  ): Promise<QuestionBankCachePayload | null> {
    return runSafely(async (db) => {
      const key = `${userId}:${courseId}:${filterHash}`;
      const entry = await db.questionBankPages.get(key);
      if (!entry || entry.userId !== userId) return null;
      if (Date.now() > entry.expiresAt && isOnline()) {
        await db.questionBankPages.delete(key);
        return null;
      }
      return entry.data;
    }, null);
  },

  async saveQuestionBankPage(
    userId: number,
    courseId: number,
    filterHash: string,
    data: QuestionBankCachePayload,
    ttlMs = OFFLINE_TTL.QUESTION_BANK_MS
  ): Promise<void> {
    await runSafely(async (db) => {
      const now = Date.now();
      await db.questionBankPages.put({
        key: `${userId}:${courseId}:${filterHash}`,
        userId,
        courseId,
        filterHash,
        data,
        updatedAt: now,
        expiresAt: now + ttlMs,
      });

      const userEntries = await db.questionBankPages
        .where('userId')
        .equals(userId)
        .sortBy('updatedAt');
      if (userEntries.length > MAX_QB_ENTRIES_PER_USER) {
        const overflow = userEntries.slice(0, userEntries.length - MAX_QB_ENTRIES_PER_USER);
        await db.questionBankPages.bulkDelete(overflow.map((e) => e.key));
      }
    }, undefined);
  },

  async getMaterials(userId: number, scope: string): Promise<StudyMaterial[] | null> {
    return runSafely(async (db) => {
      const key = `${userId}:${scope}`;
      const entry = await db.learningMaterials.get(key);
      if (!entry || entry.userId !== userId) return null;
      if (Date.now() > entry.expiresAt && isOnline()) {
        await db.learningMaterials.delete(key);
        return null;
      }
      return entry.data;
    }, null);
  },

  async saveMaterials(
    userId: number,
    scope: string,
    data: StudyMaterial[],
    ttlMs = OFFLINE_TTL.MATERIALS_MS
  ): Promise<void> {
    await runSafely(async (db) => {
      const now = Date.now();
      await db.learningMaterials.put({
        key: `${userId}:${scope}`,
        userId,
        scope,
        data,
        accessedAt: now,
        expiresAt: now + ttlMs,
      });

      const userEntries = await db.learningMaterials
        .where('userId')
        .equals(userId)
        .sortBy('accessedAt');
      if (userEntries.length > MAX_MATERIAL_ENTRIES_PER_USER) {
        const overflow = userEntries.slice(0, userEntries.length - MAX_MATERIAL_ENTRIES_PER_USER);
        await db.learningMaterials.bulkDelete(overflow.map((e) => e.key));
      }
    }, undefined);
  },

  async getDashboardSnapshot<T = Record<string, unknown>>(
    userId: number,
    role: 'student' | 'teacher',
    courseId = 0
  ): Promise<T | null> {
    return runSafely(async (db) => {
      const key = `${userId}:${role}:${courseId}`;
      const entry = await db.dashboardSnapshots.get(key);
      if (!entry || entry.userId !== userId) return null;
      if (Date.now() > entry.expiresAt && isOnline()) {
        await db.dashboardSnapshots.delete(key);
        return null;
      }
      return entry.data as T;
    }, null);
  },

  async saveDashboardSnapshot(
    userId: number,
    role: 'student' | 'teacher',
    courseId: number,
    data: Record<string, unknown>,
    ttlMs = OFFLINE_TTL.DASHBOARD_MS
  ): Promise<void> {
    await runSafely(async (db) => {
      const now = Date.now();
      await db.dashboardSnapshots.put({
        key: `${userId}:${role}:${courseId}`,
        userId,
        role,
        courseId,
        data,
        updatedAt: now,
        expiresAt: now + ttlMs,
      });
    }, undefined);
  },

  async purgeExpired(): Promise<void> {
    await runSafely(async (db) => {
      const now = Date.now();
      await Promise.all([
        db.courses.where('expiresAt').below(now).delete(),
        db.courseModules.where('expiresAt').below(now).delete(),
        db.questionBankPages.where('expiresAt').below(now).delete(),
        db.learningMaterials.where('expiresAt').below(now).delete(),
        db.dashboardSnapshots.where('expiresAt').below(now).delete(),
      ]);
    }, undefined);
  },

  async clearUserData(userId?: number): Promise<void> {
    await runSafely(async (db) => {
      if (typeof userId === 'number' && userId > 0) {
        await Promise.all([
          db.courses.where('userId').equals(userId).delete(),
          db.courseModules.where('userId').equals(userId).delete(),
          db.questionBankPages.where('userId').equals(userId).delete(),
          db.learningMaterials.where('userId').equals(userId).delete(),
          db.dashboardSnapshots.where('userId').equals(userId).delete(),
        ]);
      } else {
        await Promise.all([
          db.courses.clear(),
          db.courseModules.clear(),
          db.questionBankPages.clear(),
          db.learningMaterials.clear(),
          db.dashboardSnapshots.clear(),
        ]);
      }
    }, undefined);
  },
};

/**
 * Purges user-scoped browser caches (IndexedDB, SW API caches) upon logout or
 * account switch to guarantee zero cross-user data leakage on shared devices.
 */
export async function clearBrowserSessionCaches(userId?: number): Promise<void> {
  await offlineStore.clearUserData(userId);

  if (typeof window !== 'undefined') {
    try {
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: 'CLEAR_USER_CACHES',
        });
      }
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(
          keys
            .filter((k) => k.startsWith('nexora-api-'))
            .map((k) => window.caches.delete(k))
        );
      }
    } catch {
      // Ignore cache cleanup errors in unsupported environments
    }
  }
}
