import fs from 'fs';
import path from 'path';
import { MongoClient, type Db } from 'mongodb';
import type {
  ActivityDay,
  Cohort,
  MicroLesson,
  QuizQuestionStored,
  Syllabus,
  TopicProgressRecord,
  UserProfile,
  UserRole,
} from '../shared/types';
import { RGPV_CATALOG } from './catalog';

export interface StoredUser extends UserProfile {
  passwordHash: string;
  passwordSalt: string;
}

export interface StoredEnrollment {
  userId: string;
  syllabusId: string;
  enrolledAt: string;
}

export interface StoredQuizSession {
  id: string;
  userId: string;
  syllabusId: string;
  focusLabel: string;
  createdAt: string;
  submitted: boolean;
  questions: QuizQuestionStored[];
}

export interface StoredQuizAttempt {
  id: string;
  userId: string;
  syllabusId: string;
  syllabusCode: string;
  focusLabel: string;
  scorePercent: number;
  correctCount: number;
  totalQuestions: number;
  submittedAt: string;
  topicResults: Array<{ topicId: string; isCorrect: boolean }>;
}

export interface StoredActivityEntry {
  userId: string;
  date: string; // YYYY-MM-DD
  actions: number;
  minutes: number;
}

interface LocalStoreData {
  users: StoredUser[];
  syllabi: Syllabus[];
  enrollments: StoredEnrollment[];
  topicProgress: TopicProgressRecord[];
  quizSessions: StoredQuizSession[];
  quizAttempts: StoredQuizAttempt[];
  lessons: MicroLesson[];
  activity: StoredActivityEntry[];
  cohorts: Cohort[];
}

const LOCAL_STORE_DIR = path.resolve(process.cwd(), 'data');
const LOCAL_STORE_PATH = path.resolve(LOCAL_STORE_DIR, 'app-store.json');

let mongoClient: MongoClient | null = null;
let mongoDb: Db | null = null;
let storageMode: 'mongodb' | 'local' = 'local';
let localCache: LocalStoreData | null = null;

function createEmptyStore(): LocalStoreData {
  return {
    users: [],
    syllabi: [],
    enrollments: [],
    topicProgress: [],
    quizSessions: [],
    quizAttempts: [],
    lessons: [],
    activity: [],
    cohorts: [],
  };
}

function loadLocalStore(): LocalStoreData {
  if (localCache) return localCache;
  try {
    if (fs.existsSync(LOCAL_STORE_PATH)) {
      const raw = fs.readFileSync(LOCAL_STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
      localCache = {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        syllabi: Array.isArray(parsed.syllabi) ? parsed.syllabi : [],
        enrollments: Array.isArray(parsed.enrollments) ? parsed.enrollments : [],
        topicProgress: Array.isArray(parsed.topicProgress) ? parsed.topicProgress : [],
        quizSessions: Array.isArray(parsed.quizSessions) ? parsed.quizSessions : [],
        quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [],
        lessons: Array.isArray(parsed.lessons) ? parsed.lessons : [],
        activity: Array.isArray(parsed.activity) ? parsed.activity : [],
        cohorts: Array.isArray(parsed.cohorts) ? parsed.cohorts : [],
      };
      return localCache;
    }
  } catch (err) {
    console.error('Could not read local store; initializing fresh store.', err);
  }
  localCache = createEmptyStore();
  return localCache;
}

function persistLocalStore(): void {
  if (!localCache) return;
  if (!fs.existsSync(LOCAL_STORE_DIR)) {
    fs.mkdirSync(LOCAL_STORE_DIR, { recursive: true });
  }
  const tmpPath = `${LOCAL_STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(localCache, null, 2), 'utf8');
  fs.renameSync(tmpPath, LOCAL_STORE_PATH);
}

function isUsableMongoUri(uri: string): boolean {
  if (!uri) return false;
  if (!/^mongodb(\+srv)?:\/\//i.test(uri)) return false;
  if (/MY_MONGODB_URI|YOUR_MONGODB_URI|<password>|<username>|example\.com/i.test(uri)) return false;
  return true;
}

export async function initDatabase(): Promise<'mongodb' | 'local'> {
  const uri = process.env.MONGODB_URI?.trim() || '';
  if (!isUsableMongoUri(uri)) {
    storageMode = 'local';
    loadLocalStore();
    return storageMode;
  }

  let candidate: MongoClient | null = null;
  try {
    candidate = new MongoClient(uri, {
      serverSelectionTimeoutMS: 2500,
      connectTimeoutMS: 2500,
      retryWrites: true,
    });
    await candidate.connect();
    mongoClient = candidate;
    mongoDb = mongoClient.db(process.env.MONGODB_DB_NAME?.trim() || 'coursegraph');
    await Promise.all([
      mongoDb.collection('users').createIndex({ email: 1 }, { unique: true }),
      mongoDb.collection('users').createIndex({ id: 1 }, { unique: true }),
      mongoDb.collection('cohorts').createIndex({ code: 1 }, { unique: true }),
      mongoDb.collection('enrollments').createIndex({ userId: 1, syllabusId: 1 }, { unique: true }),
      mongoDb
        .collection('topicProgress')
        .createIndex({ userId: 1, syllabusId: 1, topicId: 1 }, { unique: true }),
      mongoDb.collection('activity').createIndex({ userId: 1, date: 1 }, { unique: true }),
    ]);
    storageMode = 'mongodb';
    console.log('Connected to MongoDB Atlas.');
    return storageMode;
  } catch (err) {
    if (candidate) {
      await candidate.close().catch(() => {});
    }
    const reason = err instanceof Error ? err.message : 'connection refused';
    console.info(`MongoDB unavailable (${reason}). Using local file store under data/app-store.json.`);
    mongoClient = null;
    mongoDb = null;
    storageMode = 'local';
    loadLocalStore();
    return storageMode;
  }
}

export function getStorageMode(): 'mongodb' | 'local' {
  return storageMode;
}

export function toPublicUser(user: StoredUser): UserProfile {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    university: user.university,
    branch: user.branch,
    semester: user.semester,
    cohortCodes: Array.isArray(user.cohortCodes) ? [...user.cohortCodes] : [],
    createdAt: user.createdAt,
  };
}

export const db = {
  async findUserByEmail(email: string): Promise<StoredUser | null> {
    const clean = String(email).trim().toLowerCase();
    if (mongoDb) {
      return mongoDb.collection<StoredUser>('users').findOne({ email: clean });
    }
    return loadLocalStore().users.find((u) => u.email === clean) ?? null;
  },

  async findUserById(id: string): Promise<StoredUser | null> {
    const clean = String(id);
    if (mongoDb) {
      return mongoDb.collection<StoredUser>('users').findOne({ id: clean });
    }
    return loadLocalStore().users.find((u) => u.id === clean) ?? null;
  },

  async createUser(user: StoredUser): Promise<void> {
    if (mongoDb) {
      await mongoDb.collection<StoredUser>('users').insertOne(user);
      return;
    }
    const store = loadLocalStore();
    store.users.push(user);
    persistLocalStore();
  },

  async updateUserCohorts(userId: string, cohortCodes: string[]): Promise<void> {
    const cleanCodes = Array.from(new Set(cohortCodes.map((c) => String(c).trim().toUpperCase())));
    if (mongoDb) {
      await mongoDb
        .collection<StoredUser>('users')
        .updateOne({ id: String(userId) }, { $set: { cohortCodes: cleanCodes } });
      return;
    }
    const store = loadLocalStore();
    const target = store.users.find((u) => u.id === userId);
    if (target) {
      target.cohortCodes = cleanCodes;
      persistLocalStore();
    }
  },

  async listStudentsByCohortCode(code: string): Promise<StoredUser[]> {
    const clean = String(code).trim().toUpperCase();
    if (mongoDb) {
      return mongoDb
        .collection<StoredUser>('users')
        .find({ role: 'student' as UserRole, cohortCodes: clean })
        .toArray();
    }
    return loadLocalStore().users.filter(
      (u) => u.role === 'student' && u.cohortCodes.includes(clean),
    );
  },

  async listSyllabiForUser(userId: string): Promise<Syllabus[]> {
    let custom: Syllabus[];
    if (mongoDb) {
      custom = await mongoDb
        .collection<Syllabus>('syllabi')
        .find({ ownerId: String(userId) })
        .sort({ createdAt: -1 })
        .toArray();
    } else {
      custom = loadLocalStore()
        .syllabi.filter((s) => s.ownerId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return [...custom, ...RGPV_CATALOG];
  },

  async getSyllabusById(id: string): Promise<Syllabus | null> {
    const clean = String(id);
    const catalogHit = RGPV_CATALOG.find((s) => s.id === clean);
    if (catalogHit) return catalogHit;
    if (mongoDb) {
      return mongoDb.collection<Syllabus>('syllabi').findOne({ id: clean });
    }
    return loadLocalStore().syllabi.find((s) => s.id === clean) ?? null;
  },

  async createCustomSyllabus(syllabus: Syllabus): Promise<void> {
    if (mongoDb) {
      await mongoDb.collection<Syllabus>('syllabi').insertOne(syllabus);
      return;
    }
    const store = loadLocalStore();
    store.syllabi.push(syllabus);
    persistLocalStore();
  },

  async deleteCustomSyllabus(id: string, ownerId: string): Promise<boolean> {
    const cleanId = String(id);
    const cleanOwner = String(ownerId);
    if (mongoDb) {
      const result = await mongoDb
        .collection<Syllabus>('syllabi')
        .deleteOne({ id: cleanId, ownerId: cleanOwner, source: 'custom' });
      if (result.deletedCount > 0) {
        await mongoDb.collection('enrollments').deleteMany({ syllabusId: cleanId, userId: cleanOwner });
        await mongoDb.collection('topicProgress').deleteMany({ syllabusId: cleanId, userId: cleanOwner });
        return true;
      }
      return false;
    }
    const store = loadLocalStore();
    const idx = store.syllabi.findIndex(
      (s) => s.id === cleanId && s.ownerId === cleanOwner && s.source === 'custom',
    );
    if (idx === -1) return false;
    store.syllabi.splice(idx, 1);
    store.enrollments = store.enrollments.filter(
      (e) => !(e.syllabusId === cleanId && e.userId === cleanOwner),
    );
    store.topicProgress = store.topicProgress.filter(
      (p) => !(p.syllabusId === cleanId && p.userId === cleanOwner),
    );
    persistLocalStore();
    return true;
  },

  async listEnrollments(userId: string): Promise<StoredEnrollment[]> {
    const clean = String(userId);
    if (mongoDb) {
      return mongoDb.collection<StoredEnrollment>('enrollments').find({ userId: clean }).toArray();
    }
    return loadLocalStore().enrollments.filter((e) => e.userId === clean);
  },

  async ensureEnrollment(userId: string, syllabusId: string): Promise<void> {
    const cleanUser = String(userId);
    const cleanSyl = String(syllabusId);
    if (mongoDb) {
      await mongoDb.collection<StoredEnrollment>('enrollments').updateOne(
        { userId: cleanUser, syllabusId: cleanSyl },
        { $setOnInsert: { userId: cleanUser, syllabusId: cleanSyl, enrolledAt: new Date().toISOString() } },
        { upsert: true },
      );
      return;
    }
    const store = loadLocalStore();
    const exists = store.enrollments.some(
      (e) => e.userId === cleanUser && e.syllabusId === cleanSyl,
    );
    if (!exists) {
      store.enrollments.push({
        userId: cleanUser,
        syllabusId: cleanSyl,
        enrolledAt: new Date().toISOString(),
      });
      persistLocalStore();
    }
  },

  async listTopicProgress(userId: string, syllabusId?: string): Promise<TopicProgressRecord[]> {
    const cleanUser = String(userId);
    if (mongoDb) {
      const filter: Record<string, string> = { userId: cleanUser };
      if (syllabusId) filter.syllabusId = String(syllabusId);
      return mongoDb.collection<TopicProgressRecord>('topicProgress').find(filter).toArray();
    }
    return loadLocalStore().topicProgress.filter(
      (p) => p.userId === cleanUser && (!syllabusId || p.syllabusId === syllabusId),
    );
  },

  async upsertTopicProgress(record: TopicProgressRecord): Promise<void> {
    if (mongoDb) {
      await mongoDb.collection<TopicProgressRecord>('topicProgress').updateOne(
        {
          userId: record.userId,
          syllabusId: record.syllabusId,
          topicId: record.topicId,
        },
        { $set: record },
        { upsert: true },
      );
      return;
    }
    const store = loadLocalStore();
    const idx = store.topicProgress.findIndex(
      (p) =>
        p.userId === record.userId &&
        p.syllabusId === record.syllabusId &&
        p.topicId === record.topicId,
    );
    if (idx === -1) {
      store.topicProgress.push(record);
    } else {
      store.topicProgress[idx] = record;
    }
    persistLocalStore();
  },

  async saveQuizSession(session: StoredQuizSession): Promise<void> {
    if (mongoDb) {
      await mongoDb.collection<StoredQuizSession>('quizSessions').insertOne(session);
      return;
    }
    const store = loadLocalStore();
    store.quizSessions.push(session);
    persistLocalStore();
  },

  async getQuizSession(id: string, userId: string): Promise<StoredQuizSession | null> {
    const cleanId = String(id);
    const cleanUser = String(userId);
    if (mongoDb) {
      return mongoDb
        .collection<StoredQuizSession>('quizSessions')
        .findOne({ id: cleanId, userId: cleanUser });
    }
    return (
      loadLocalStore().quizSessions.find((q) => q.id === cleanId && q.userId === cleanUser) ?? null
    );
  },

  async markQuizSessionSubmitted(id: string, userId: string): Promise<void> {
    if (mongoDb) {
      await mongoDb
        .collection<StoredQuizSession>('quizSessions')
        .updateOne({ id: String(id), userId: String(userId) }, { $set: { submitted: true } });
      return;
    }
    const store = loadLocalStore();
    const session = store.quizSessions.find((q) => q.id === id && q.userId === userId);
    if (session) {
      session.submitted = true;
      persistLocalStore();
    }
  },

  async saveQuizAttempt(attempt: StoredQuizAttempt): Promise<void> {
    if (mongoDb) {
      await mongoDb.collection<StoredQuizAttempt>('quizAttempts').insertOne(attempt);
      return;
    }
    const store = loadLocalStore();
    store.quizAttempts.push(attempt);
    persistLocalStore();
  },

  async listQuizAttempts(userId: string, limit = 12): Promise<StoredQuizAttempt[]> {
    const clean = String(userId);
    if (mongoDb) {
      return mongoDb
        .collection<StoredQuizAttempt>('quizAttempts')
        .find({ userId: clean })
        .sort({ submittedAt: -1 })
        .limit(limit)
        .toArray();
    }
    return loadLocalStore()
      .quizAttempts.filter((a) => a.userId === clean)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
      .slice(0, limit);
  },

  async findLesson(userId: string, syllabusId: string, topicId: string): Promise<MicroLesson | null> {
    if (mongoDb) {
      return mongoDb.collection<MicroLesson>('lessons').findOne({
        userId: String(userId),
        syllabusId: String(syllabusId),
        topicId: String(topicId),
      });
    }
    return (
      loadLocalStore().lessons.find(
        (l) => l.userId === userId && l.syllabusId === syllabusId && l.topicId === topicId,
      ) ?? null
    );
  },

  async getLessonById(lessonId: string, userId: string): Promise<MicroLesson | null> {
    if (mongoDb) {
      return mongoDb
        .collection<MicroLesson>('lessons')
        .findOne({ id: String(lessonId), userId: String(userId) });
    }
    return (
      loadLocalStore().lessons.find((l) => l.id === lessonId && l.userId === userId) ?? null
    );
  },

  async saveLesson(lesson: MicroLesson): Promise<void> {
    if (mongoDb) {
      await mongoDb.collection<MicroLesson>('lessons').updateOne(
        {
          userId: lesson.userId,
          syllabusId: lesson.syllabusId,
          topicId: lesson.topicId,
        },
        { $set: lesson },
        { upsert: true },
      );
      return;
    }
    const store = loadLocalStore();
    const idx = store.lessons.findIndex(
      (l) =>
        l.userId === lesson.userId &&
        l.syllabusId === lesson.syllabusId &&
        l.topicId === lesson.topicId,
    );
    if (idx === -1) store.lessons.push(lesson);
    else store.lessons[idx] = lesson;
    persistLocalStore();
  },

  async logActivity(userId: string, date: string, minutes: number): Promise<void> {
    const cleanUser = String(userId);
    const cleanDate = String(date);
    const safeMinutes = Math.max(1, Math.min(240, Math.round(minutes)));
    if (mongoDb) {
      await mongoDb.collection<StoredActivityEntry>('activity').updateOne(
        { userId: cleanUser, date: cleanDate },
        { $inc: { actions: 1, minutes: safeMinutes } },
        { upsert: true },
      );
      return;
    }
    const store = loadLocalStore();
    const existing = store.activity.find((a) => a.userId === cleanUser && a.date === cleanDate);
    if (existing) {
      existing.actions += 1;
      existing.minutes += safeMinutes;
    } else {
      store.activity.push({ userId: cleanUser, date: cleanDate, actions: 1, minutes: safeMinutes });
    }
    persistLocalStore();
  },

  async getActivityCalendar(userId: string, days = 28): Promise<ActivityDay[]> {
    const cleanUser = String(userId);
    let entries: StoredActivityEntry[];
    if (mongoDb) {
      entries = await mongoDb
        .collection<StoredActivityEntry>('activity')
        .find({ userId: cleanUser })
        .toArray();
    } else {
      entries = loadLocalStore().activity.filter((a) => a.userId === cleanUser);
    }
    const map = new Map(entries.map((e) => [e.date, e]));
    const result: ActivityDay[] = [];
    const now = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
      const key = d.toISOString().slice(0, 10);
      const hit = map.get(key);
      result.push({
        date: key,
        actions: hit?.actions ?? 0,
        minutes: hit?.minutes ?? 0,
      });
    }
    return result;
  },

  async createCohort(cohort: Cohort): Promise<void> {
    if (mongoDb) {
      await mongoDb.collection<Cohort>('cohorts').insertOne(cohort);
      return;
    }
    const store = loadLocalStore();
    store.cohorts.push(cohort);
    persistLocalStore();
  },

  async findCohortByCode(code: string): Promise<Cohort | null> {
    const clean = String(code).trim().toUpperCase();
    if (mongoDb) {
      return mongoDb.collection<Cohort>('cohorts').findOne({ code: clean });
    }
    return loadLocalStore().cohorts.find((c) => c.code === clean) ?? null;
  },

  async listCohortsByTeacher(teacherId: string): Promise<Cohort[]> {
    const clean = String(teacherId);
    if (mongoDb) {
      return mongoDb
        .collection<Cohort>('cohorts')
        .find({ teacherId: clean })
        .sort({ createdAt: -1 })
        .toArray();
    }
    return loadLocalStore()
      .cohorts.filter((c) => c.teacherId === clean)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
};

export function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function computeStreak(calendar: ActivityDay[]): {
  current: number;
  longest: number;
  activeToday: boolean;
  totalMinutesWeek: number;
} {
  let longest = 0;
  let running = 0;
  for (const day of calendar) {
    if (day.actions > 0) {
      running += 1;
      if (running > longest) longest = running;
    } else {
      running = 0;
    }
  }
  const activeToday = (calendar[calendar.length - 1]?.actions ?? 0) > 0;
  let current = 0;
  const startIdx = activeToday ? calendar.length - 1 : calendar.length - 2;
  for (let i = startIdx; i >= 0; i--) {
    if (calendar[i].actions > 0) current += 1;
    else break;
  }
  const totalMinutesWeek = calendar.slice(-7).reduce((sum, d) => sum + d.minutes, 0);
  return { current, longest, activeToday, totalMinutesWeek };
}
