import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import path from 'path';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import type {
  DashboardSummary,
  RoadmapResponse,
  RoadmapTopicNode,
  Syllabus,
  TeacherOverview,
  TopicProgressRecord,
  TopicStatus,
} from './shared/types';
import { RGPV_CATALOG } from './server/catalog';
import {
  hashPassword,
  issueToken,
  requireAuth,
  requireRole,
  verifyPassword,
  type AuthedRequest,
} from './server/auth';
import {
  computeStreak,
  db,
  getStorageMode,
  initDatabase,
  todayKey,
  toPublicUser,
} from './server/db';
import {
  generateDiagnosticQuizWithAI,
  generateMicroLessonWithAI,
  parseSyllabusWithAI,
} from './server/ai';

const PORT = Number(process.env.PORT) || 3000;

function scoreToStatus(score: number, attempts: number): TopicStatus {
  if (attempts === 0) return 'untested';
  if (score >= 78) return 'mastered';
  if (score >= 52) return 'review';
  return 'gap';
}

function computeSyllabusStats(syllabus: Syllabus, progressMap: Map<string, TopicProgressRecord>) {
  let masteredCount = 0;
  let reviewCount = 0;
  let gapCount = 0;
  let untestedCount = 0;

  let examNumerator = 0;
  let examDenominator = 0;
  let dsaNumerator = 0;
  let dsaDenominator = 0;
  let totalScoreSum = 0;

  for (const topic of syllabus.topics) {
    const rec = progressMap.get(topic.id);
    const score = rec?.score ?? 0;
    const status = rec?.status ?? 'untested';
    totalScoreSum += score;

    if (status === 'mastered') masteredCount += 1;
    else if (status === 'review') reviewCount += 1;
    else if (status === 'gap') gapCount += 1;
    else untestedCount += 1;

    const examWeight = topic.examWeight === 'High' ? 3 : topic.examWeight === 'Medium' ? 2 : 1;
    if (topic.track === 'exam' || topic.track === 'both') {
      examDenominator += examWeight * 100;
      examNumerator += examWeight * score;
    }
    if (topic.track === 'dsa' || topic.track === 'both') {
      dsaDenominator += 100;
      dsaNumerator += score;
    }
  }

  const totalTopics = syllabus.topics.length;
  return {
    totalTopics,
    masteredCount,
    reviewCount,
    gapCount,
    untestedCount,
    examReadiness: examDenominator > 0 ? Math.round((examNumerator / examDenominator) * 100) : 0,
    dsaReadiness: dsaDenominator > 0 ? Math.round((dsaNumerator / dsaDenominator) * 100) : 0,
    overallMastery: totalTopics > 0 ? Math.round(totalScoreSum / totalTopics) : 0,
  };
}

function buildCohortCode(courseCode: string): string {
  const cleanCode = courseCode
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${cleanCode || 'CG'}-${rand}`;
}

async function startServer() {
  await initDatabase();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      storageMode: getStorageMode(),
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.get('/api/catalog', (_req, res) => {
    res.json({ syllabi: RGPV_CATALOG });
  });

  const registerSchema = z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().max(120),
    password: z.string().min(6).max(128),
    role: z.enum(['student', 'teacher']),
    university: z.string().trim().min(2).max(100).default('RGPV Bhopal'),
    branch: z.string().trim().min(2).max(100).default('Computer Science & Engineering'),
    semester: z.coerce.number().int().min(1).max(8).default(4),
    cohortCode: z.string().trim().max(24).optional(),
  });

  app.post('/api/auth/register', async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const existing = await db.findUserByEmail(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const joinedCodes: string[] = [];
    if (parsed.data.role === 'student' && parsed.data.cohortCode?.trim()) {
      const cohort = await db.findCohortByCode(parsed.data.cohortCode.trim());
      if (cohort) {
        joinedCodes.push(cohort.code);
      }
    }

    const { salt, hash } = hashPassword(parsed.data.password);
    const userId = `usr-${crypto.randomBytes(6).toString('hex')}`;
    const newUser = {
      id: userId,
      name: parsed.data.name,
      email,
      role: parsed.data.role,
      university: parsed.data.university,
      branch: parsed.data.branch,
      semester: parsed.data.semester,
      cohortCodes: joinedCodes,
      createdAt: new Date().toISOString(),
      passwordHash: hash,
      passwordSalt: salt,
    };
    await db.createUser(newUser);

    if (newUser.role === 'student') {
      // Auto-enroll in a matching semester syllabus so the roadmap is ready right away.
      const matching =
        RGPV_CATALOG.find((s) => s.semester === newUser.semester) ?? RGPV_CATALOG[1];
      await db.ensureEnrollment(userId, matching.id);
      if (joinedCodes.length > 0) {
        const cohort = await db.findCohortByCode(joinedCodes[0]);
        if (cohort) await db.ensureEnrollment(userId, cohort.syllabusId);
      }
    } else {
      // Create an initial faculty cohort linked to CS-402 so teacher analytics work immediately.
      const defaultSyl = RGPV_CATALOG.find((s) => s.id === 'rgpv-cs-402') ?? RGPV_CATALOG[0];
      await db.createCohort({
        id: `coh-${crypto.randomBytes(5).toString('hex')}`,
        teacherId: userId,
        name: `${defaultSyl.code} Section A`,
        code: buildCohortCode(defaultSyl.code),
        syllabusId: defaultSyl.id,
        syllabusCode: defaultSyl.code,
        syllabusTitle: defaultSyl.title,
        createdAt: new Date().toISOString(),
      });
    }

    const token = issueToken({ id: newUser.id, role: newUser.role, email: newUser.email });
    res.status(201).json({ token, user: toPublicUser(newUser) });
  });

  const loginSchema = z.object({
    email: z.string().trim().email(),
    password: z.string().min(1),
  });

  app.post('/api/auth/login', async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid email and password.' });
      return;
    }
    const user = await db.findUserByEmail(parsed.data.email.toLowerCase());
    if (!user || !verifyPassword(parsed.data.password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Incorrect email or password.' });
      return;
    }
    const token = issueToken({ id: user.id, role: user.role, email: user.email });
    res.json({ token, user: toPublicUser(user) });
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthedRequest, res) => {
    const user = await db.findUserById(req.auth!.sub);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.json({ user: toPublicUser(user), storageMode: getStorageMode() });
  });

  app.post('/api/auth/join-cohort', requireAuth, async (req: AuthedRequest, res) => {
    const parsed = z.object({ code: z.string().trim().min(3).max(24) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid class join code.' });
      return;
    }
    const cohort = await db.findCohortByCode(parsed.data.code);
    if (!cohort) {
      res.status(404).json({ error: 'No class cohort found with that join code.' });
      return;
    }
    const user = await db.findUserById(req.auth!.sub);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const updatedCodes = Array.from(new Set([...user.cohortCodes, cohort.code]));
    await db.updateUserCohorts(user.id, updatedCodes);
    await db.ensureEnrollment(user.id, cohort.syllabusId);
    res.json({ cohort, cohortCodes: updatedCodes });
  });

  app.get('/api/syllabi', requireAuth, async (req: AuthedRequest, res) => {
    const [syllabi, enrollments] = await Promise.all([
      db.listSyllabiForUser(req.auth!.sub),
      db.listEnrollments(req.auth!.sub),
    ]);
    const enrolledIds = enrollments.map((e) => e.syllabusId);
    res.json({ syllabi, enrolledIds });
  });

  const parseUploadSchema = z.object({
    courseCode: z.string().trim().min(2).max(24),
    title: z.string().trim().min(3).max(120),
    university: z.string().trim().min(2).max(100).default('RGPV Bhopal'),
    branch: z.string().trim().min(2).max(100).default('Computer Science & Engineering'),
    semester: z.coerce.number().int().min(1).max(8).default(4),
    rawText: z.string().max(24000).optional(),
    fileMimeType: z
      .enum(['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain'])
      .optional(),
    fileBase64: z.string().max(6_000_000).optional(),
  });

  app.post('/api/syllabi/parse-upload', requireAuth, async (req: AuthedRequest, res) => {
    const parsed = parseUploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid syllabus upload.' });
      return;
    }
    const { rawText, fileBase64, fileMimeType } = parsed.data;
    if (!rawText?.trim() && !fileBase64) {
      res.status(400).json({ error: 'Paste your syllabus text or attach a syllabus PDF/image.' });
      return;
    }

    try {
      let effectiveText = rawText?.trim();
      let effectiveBase64: string | undefined;
      let effectiveMime: string | undefined;

      if (fileBase64 && fileMimeType === 'text/plain') {
        effectiveText = `${effectiveText || ''}\n${Buffer.from(fileBase64, 'base64').toString('utf8')}`.trim();
      } else if (fileBase64 && fileMimeType) {
        effectiveBase64 = fileBase64;
        effectiveMime = fileMimeType;
      }

      const topics = await parseSyllabusWithAI({
        courseCode: parsed.data.courseCode.toUpperCase(),
        title: parsed.data.title,
        university: parsed.data.university,
        branch: parsed.data.branch,
        semester: parsed.data.semester,
        rawText: effectiveText,
        fileBase64: effectiveBase64,
        fileMimeType: effectiveMime,
      });

      const syllabus: Syllabus = {
        id: `custom-${crypto.randomBytes(5).toString('hex')}`,
        code: parsed.data.courseCode.toUpperCase(),
        title: parsed.data.title,
        university: parsed.data.university,
        branch: parsed.data.branch,
        semester: parsed.data.semester,
        description: `Uploaded custom syllabus with ${topics.length} structured topics.`,
        source: 'custom',
        ownerId: req.auth!.sub,
        createdAt: new Date().toISOString(),
        topics,
      };
      await db.createCustomSyllabus(syllabus);
      await db.ensureEnrollment(req.auth!.sub, syllabus.id);
      res.status(201).json({ syllabus });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to parse syllabus.' });
    }
  });

  app.post('/api/syllabi/enroll', requireAuth, async (req: AuthedRequest, res) => {
    const parsed = z.object({ syllabusId: z.string().trim().min(1).max(80) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid syllabus ID.' });
      return;
    }
    const syl = await db.getSyllabusById(parsed.data.syllabusId);
    if (!syl || (syl.source === 'custom' && syl.ownerId !== req.auth!.sub)) {
      res.status(404).json({ error: 'Syllabus not found.' });
      return;
    }
    await db.ensureEnrollment(req.auth!.sub, syl.id);
    res.json({ enrolled: true, syllabusId: syl.id });
  });

  app.delete('/api/syllabi/:id', requireAuth, async (req: AuthedRequest, res) => {
    const deleted = await db.deleteCustomSyllabus(req.params.id, req.auth!.sub);
    if (!deleted) {
      res.status(404).json({ error: 'Custom syllabus not found or you do not have permission to delete it.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.get('/api/roadmap/:syllabusId', requireAuth, async (req: AuthedRequest, res) => {
    const syllabus = await db.getSyllabusById(req.params.syllabusId);
    if (!syllabus || (syllabus.source === 'custom' && syllabus.ownerId !== req.auth!.sub)) {
      res.status(404).json({ error: 'Syllabus not found.' });
      return;
    }
    await db.ensureEnrollment(req.auth!.sub, syllabus.id);
    const records = await db.listTopicProgress(req.auth!.sub, syllabus.id);
    const progressMap = new Map(records.map((r) => [r.topicId, r]));

    const nodes: RoadmapTopicNode[] = syllabus.topics.map((t) => {
      const rec = progressMap.get(t.id);
      const prereqsMet = t.prerequisites.every((pid) => {
        const pr = progressMap.get(pid);
        return pr && (pr.status === 'mastered' || pr.status === 'review');
      });
      return {
        ...t,
        score: rec?.score ?? 0,
        attempts: rec?.attempts ?? 0,
        status: rec?.status ?? 'untested',
        lastPracticedAt: rec?.lastPracticedAt ?? null,
        completedPracticeCount: rec?.completedPracticeIds.length ?? 0,
        prerequisitesMet: t.prerequisites.length === 0 || prereqsMet,
      };
    });

    const response: RoadmapResponse = {
      syllabus,
      nodes,
      stats: computeSyllabusStats(syllabus, progressMap),
    };
    res.json(response);
  });

  const generateQuizSchema = z.object({
    syllabusId: z.string().trim().min(1),
    topicIds: z.array(z.string().trim()).max(12).optional(),
    questionCount: z.coerce.number().int().min(4).max(10).default(6),
    mode: z.enum(['adaptive', 'focused', 'full']).default('adaptive'),
  });

  app.post('/api/quiz/generate', requireAuth, async (req: AuthedRequest, res) => {
    const parsed = generateQuizSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid quiz request.' });
      return;
    }
    const syllabus = await db.getSyllabusById(parsed.data.syllabusId);
    if (!syllabus || (syllabus.source === 'custom' && syllabus.ownerId !== req.auth!.sub)) {
      res.status(404).json({ error: 'Syllabus not found.' });
      return;
    }

    const progress = await db.listTopicProgress(req.auth!.sub, syllabus.id);
    const progressMap = new Map(progress.map((p) => [p.topicId, p]));

    let targetTopics = syllabus.topics;
    if (parsed.data.topicIds && parsed.data.topicIds.length > 0) {
      const idSet = new Set(parsed.data.topicIds);
      const filtered = syllabus.topics.filter((t) => idSet.has(t.id));
      if (filtered.length > 0) targetTopics = filtered;
    } else if (parsed.data.mode === 'adaptive') {
      // Prioritize gaps, untested topics, then review topics.
      targetTopics = [...syllabus.topics]
        .sort((a, b) => {
          const sa = progressMap.get(a.id);
          const sb = progressMap.get(b.id);
          const rank = (r?: TopicProgressRecord) =>
            !r || r.status === 'untested' ? 1 : r.status === 'gap' ? 0 : r.status === 'review' ? 2 : 3;
          const diff = rank(sa) - rank(sb);
          if (diff !== 0) return diff;
          return (sa?.score ?? 0) - (sb?.score ?? 0);
        })
        .slice(0, Math.min(4, syllabus.topics.length));
    }

    const focusLabel =
      targetTopics.length === 1
        ? targetTopics[0].title
        : parsed.data.mode === 'adaptive'
          ? `Adaptive Gap Check · ${targetTopics.length} Topics`
          : `Full Course Diagnostic · ${syllabus.code}`;

    try {
      const questions = await generateDiagnosticQuizWithAI({
        syllabus,
        targetTopics,
        questionCount: parsed.data.questionCount,
      });

      const session = {
        id: `quiz-${crypto.randomBytes(6).toString('hex')}`,
        userId: req.auth!.sub,
        syllabusId: syllabus.id,
        focusLabel,
        createdAt: new Date().toISOString(),
        submitted: false,
        questions,
      };
      await db.saveQuizSession(session);

      res.status(201).json({
        id: session.id,
        userId: session.userId,
        syllabusId: session.syllabusId,
        focusLabel: session.focusLabel,
        createdAt: session.createdAt,
        questions: session.questions.map(({ correctIndex: _c, explanation: _e, ...pub }) => pub),
      });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Quiz generation failed.' });
    }
  });

  const submitQuizSchema = z.object({
    sessionId: z.string().trim().min(1),
    answers: z.record(z.string(), z.number().int().min(0).max(3)),
  });

  app.post('/api/quiz/submit', requireAuth, async (req: AuthedRequest, res) => {
    const parsed = submitQuizSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid quiz submission payload.' });
      return;
    }
    const session = await db.getQuizSession(parsed.data.sessionId, req.auth!.sub);
    if (!session) {
      res.status(404).json({ error: 'Quiz session not found.' });
      return;
    }
    if (session.submitted) {
      res.status(409).json({ error: 'This quiz session has already been submitted.' });
      return;
    }

    const syllabus = await db.getSyllabusById(session.syllabusId);
    if (!syllabus) {
      res.status(404).json({ error: 'Associated syllabus not found.' });
      return;
    }

    const existingRecords = await db.listTopicProgress(req.auth!.sub, session.syllabusId);
    const progressMap = new Map(existingRecords.map((r) => [r.topicId, r]));

    let correctCount = 0;
    const perTopic = new Map<string, { correct: number; total: number }>();
    const feedback = session.questions.map((q) => {
      const selected = parsed.data.answers[q.id] ?? -1;
      const isCorrect = selected === q.correctIndex;
      if (isCorrect) correctCount += 1;

      const bucket = perTopic.get(q.topicId) ?? { correct: 0, total: 0 };
      bucket.total += 1;
      if (isCorrect) bucket.correct += 1;
      perTopic.set(q.topicId, bucket);

      return {
        questionId: q.id,
        topicId: q.topicId,
        topicTitle: q.topicTitle,
        prompt: q.prompt,
        options: q.options,
        selectedIndex: selected,
        correctIndex: q.correctIndex,
        isCorrect,
        explanation: q.explanation,
      };
    });

    const updatedTopics: Array<{ topicId: string; status: TopicStatus; score: number }> = [];
    const nowIso = new Date().toISOString();

    for (const [topicId, stats] of perTopic.entries()) {
      const existing = progressMap.get(topicId);
      const sessionPercent = (stats.correct / stats.total) * 100;
      const prevAttempts = existing?.attempts ?? 0;
      const nextScore =
        prevAttempts === 0
          ? Math.round(sessionPercent)
          : Math.round(existing!.score * 0.4 + sessionPercent * 0.6);
      const nextAttempts = prevAttempts + 1;
      const status = scoreToStatus(nextScore, nextAttempts);

      const record: TopicProgressRecord = {
        userId: req.auth!.sub,
        syllabusId: session.syllabusId,
        topicId,
        score: nextScore,
        attempts: nextAttempts,
        correctCount: (existing?.correctCount ?? 0) + stats.correct,
        totalQuestions: (existing?.totalQuestions ?? 0) + stats.total,
        status,
        completedPracticeIds: existing?.completedPracticeIds ?? [],
        lastPracticedAt: nowIso,
      };
      await db.upsertTopicProgress(record);
      updatedTopics.push({ topicId, status, score: nextScore });
    }

    const totalQuestions = session.questions.length;
    const scorePercent = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
    const attemptId = `att-${crypto.randomBytes(6).toString('hex')}`;

    await db.markQuizSessionSubmitted(session.id, req.auth!.sub);
    await db.saveQuizAttempt({
      id: attemptId,
      userId: req.auth!.sub,
      syllabusId: session.syllabusId,
      syllabusCode: syllabus.code,
      focusLabel: session.focusLabel,
      scorePercent,
      correctCount,
      totalQuestions,
      submittedAt: nowIso,
      topicResults: feedback.map((f) => ({ topicId: f.topicId, isCorrect: f.isCorrect })),
    });
    await db.ensureEnrollment(req.auth!.sub, session.syllabusId);
    await db.logActivity(req.auth!.sub, todayKey(), Math.max(8, totalQuestions * 2));

    const calendar = await db.getActivityCalendar(req.auth!.sub, 28);
    const streak = computeStreak(calendar);

    res.json({
      attemptId,
      syllabusId: session.syllabusId,
      scorePercent,
      correctCount,
      totalQuestions,
      streakDays: streak.current,
      feedback,
      updatedTopics,
    });
  });

  const lessonGenSchema = z.object({
    syllabusId: z.string().trim().min(1),
    topicId: z.string().trim().min(1),
    regenerate: z.boolean().optional(),
  });

  app.post('/api/lessons/generate', requireAuth, async (req: AuthedRequest, res) => {
    const parsed = lessonGenSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid lesson request.' });
      return;
    }
    const syllabus = await db.getSyllabusById(parsed.data.syllabusId);
    if (!syllabus || (syllabus.source === 'custom' && syllabus.ownerId !== req.auth!.sub)) {
      res.status(404).json({ error: 'Syllabus not found.' });
      return;
    }
    const topic = syllabus.topics.find((t) => t.id === parsed.data.topicId);
    if (!topic) {
      res.status(404).json({ error: 'Topic not found in this syllabus.' });
      return;
    }

    if (!parsed.data.regenerate) {
      const cached = await db.findLesson(req.auth!.sub, syllabus.id, topic.id);
      if (cached) {
        res.json({ lesson: cached, cached: true });
        return;
      }
    }

    const records = await db.listTopicProgress(req.auth!.sub, syllabus.id);
    const rec = records.find((r) => r.topicId === topic.id);

    try {
      const lesson = await generateMicroLessonWithAI({
        userId: req.auth!.sub,
        syllabus,
        topic,
        currentStatus: rec?.status ?? 'untested',
        currentScore: rec?.score ?? 0,
      });
      await db.saveLesson(lesson);
      await db.logActivity(req.auth!.sub, todayKey(), 6);
      res.status(201).json({ lesson, cached: false });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Lesson generation failed.' });
    }
  });

  app.post('/api/lessons/:lessonId/practice', requireAuth, async (req: AuthedRequest, res) => {
    const parsed = z.object({ problemId: z.string().trim().min(1) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Missing practice problem ID.' });
      return;
    }
    const lesson = await db.getLessonById(req.params.lessonId, req.auth!.sub);
    if (!lesson) {
      res.status(404).json({ error: 'Lesson not found.' });
      return;
    }
    const validProblem = lesson.practiceProblems.some((p) => p.id === parsed.data.problemId);
    if (!validProblem) {
      res.status(404).json({ error: 'Practice problem not found in this lesson.' });
      return;
    }

    const completedSet = new Set(lesson.completedPracticeIds);
    const newlyCompleted = !completedSet.has(parsed.data.problemId);
    completedSet.add(parsed.data.problemId);
    lesson.completedPracticeIds = Array.from(completedSet);
    await db.saveLesson(lesson);

    if (newlyCompleted) {
      const progressList = await db.listTopicProgress(req.auth!.sub, lesson.syllabusId);
      const existing = progressList.find((p) => p.topicId === lesson.topicId);
      const nextScore = Math.min(100, (existing?.score ?? 35) + 12);
      const nextAttempts = Math.max(1, existing?.attempts ?? 0);
      await db.upsertTopicProgress({
        userId: req.auth!.sub,
        syllabusId: lesson.syllabusId,
        topicId: lesson.topicId,
        score: nextScore,
        attempts: nextAttempts,
        correctCount: existing?.correctCount ?? 0,
        totalQuestions: existing?.totalQuestions ?? 0,
        status: scoreToStatus(nextScore, nextAttempts),
        completedPracticeIds: lesson.completedPracticeIds,
        lastPracticedAt: new Date().toISOString(),
      });
      await db.logActivity(req.auth!.sub, todayKey(), 10);
    }

    res.json({ completedPracticeIds: lesson.completedPracticeIds });
  });

  app.get('/api/dashboard', requireAuth, async (req: AuthedRequest, res) => {
    const user = await db.findUserById(req.auth!.sub);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const [enrollments, allProgress, calendar, attempts] = await Promise.all([
      db.listEnrollments(user.id),
      db.listTopicProgress(user.id),
      db.getActivityCalendar(user.id, 28),
      db.listQuizAttempts(user.id, 8),
    ]);

    const enrolledSyllabiData: DashboardSummary['enrolledSyllabi'] = [];
    const priorityGaps: DashboardSummary['priorityGaps'] = [];

    let sumExam = 0;
    let sumDsa = 0;
    let sumMastery = 0;
    let totalMastered = 0;
    let totalTracked = 0;
    let totalWeakGaps = 0;

    for (const enr of enrollments) {
      const syl = await db.getSyllabusById(enr.syllabusId);
      if (!syl) continue;
      const pMap = new Map(
        allProgress.filter((p) => p.syllabusId === syl.id).map((p) => [p.topicId, p]),
      );
      const stats = computeSyllabusStats(syl, pMap);
      enrolledSyllabiData.push({
        id: syl.id,
        code: syl.code,
        title: syl.title,
        semester: syl.semester,
        masteredCount: stats.masteredCount,
        gapCount: stats.gapCount,
        totalTopics: stats.totalTopics,
        examReadiness: stats.examReadiness,
        dsaReadiness: stats.dsaReadiness,
      });

      sumExam += stats.examReadiness;
      sumDsa += stats.dsaReadiness;
      sumMastery += stats.overallMastery;
      totalMastered += stats.masteredCount;
      totalTracked += stats.totalTopics;
      totalWeakGaps += stats.gapCount;

      for (const t of syl.topics) {
        const rec = pMap.get(t.id);
        const status = rec?.status ?? 'untested';
        if (status === 'gap' || status === 'review' || status === 'untested') {
          priorityGaps.push({
            syllabusId: syl.id,
            syllabusCode: syl.code,
            topicId: t.id,
            topicTitle: t.title,
            unitNumber: t.unitNumber,
            status,
            score: rec?.score ?? 0,
            track: t.track,
            examWeight: t.examWeight,
          });
        }
      }
    }

    priorityGaps.sort((a, b) => {
      const rank = (s: TopicStatus) => (s === 'gap' ? 0 : s === 'review' ? 1 : 2);
      const diff = rank(a.status) - rank(b.status);
      if (diff !== 0) return diff;
      const wt = (w: 'High' | 'Medium' | 'Low') => (w === 'High' ? 0 : w === 'Medium' ? 1 : 2);
      return wt(a.examWeight) - wt(b.examWeight);
    });

    const count = enrolledSyllabiData.length;
    const summary: DashboardSummary = {
      storageMode: getStorageMode(),
      user: toPublicUser(user),
      streak: computeStreak(calendar),
      readiness: {
        examReadiness: count > 0 ? Math.round(sumExam / count) : 0,
        dsaReadiness: count > 0 ? Math.round(sumDsa / count) : 0,
        overallMastery: count > 0 ? Math.round(sumMastery / count) : 0,
        topicsMastered: totalMastered,
        topicsTracked: totalTracked,
        weakGaps: totalWeakGaps,
      },
      enrolledSyllabi: enrolledSyllabiData,
      priorityGaps: priorityGaps.slice(0, 6),
      activityCalendar: calendar,
      recentAttempts: attempts.map((a) => ({
        id: a.id,
        syllabusId: a.syllabusId,
        syllabusCode: a.syllabusCode,
        focusLabel: a.focusLabel,
        scorePercent: a.scorePercent,
        correctCount: a.correctCount,
        totalQuestions: a.totalQuestions,
        submittedAt: a.submittedAt,
      })),
    };

    res.json(summary);
  });

  app.get(
    '/api/teacher/overview',
    requireAuth,
    requireRole('teacher'),
    async (req: AuthedRequest, res) => {
      const cohorts = await db.listCohortsByTeacher(req.auth!.sub);
      const requestedId =
        typeof req.query.cohortId === 'string' ? req.query.cohortId : cohorts[0]?.id ?? null;

      const cohortSummaries: TeacherOverview['cohorts'] = [];
      let selectedCohortSyllabus: Syllabus | null = null;
      let selectedStudents: TeacherOverview['students'] = [];
      const topicAgg = new Map<
        string,
        {
          totalScore: number;
          scoredCount: number;
          gapStudents: number;
          reviewStudents: number;
          masteredStudents: number;
          untestedStudents: number;
        }
      >();

      for (const coh of cohorts) {
        const syllabus = await db.getSyllabusById(coh.syllabusId);
        const students = await db.listStudentsByCohortCode(coh.code);
        let sumMastery = 0;
        let sumExam = 0;
        let sumDsa = 0;
        const weakTopicSet = new Set<string>();

        if (coh.id === requestedId && syllabus) {
          selectedCohortSyllabus = syllabus;
          for (const t of syllabus.topics) {
            topicAgg.set(t.id, {
              totalScore: 0,
              scoredCount: 0,
              gapStudents: 0,
              reviewStudents: 0,
              masteredStudents: 0,
              untestedStudents: 0,
            });
          }
        }

        for (const st of students) {
          const progress = syllabus ? await db.listTopicProgress(st.id, syllabus.id) : [];
          const pMap = new Map(progress.map((p) => [p.topicId, p]));
          const stats = syllabus
            ? computeSyllabusStats(syllabus, pMap)
            : { overallMastery: 0, examReadiness: 0, dsaReadiness: 0, gapCount: 0 };

          sumMastery += stats.overallMastery;
          sumExam += stats.examReadiness;
          sumDsa += stats.dsaReadiness;

          if (syllabus) {
            for (const t of syllabus.topics) {
              const rec = pMap.get(t.id);
              const status = rec?.status ?? 'untested';
              if (status === 'gap') weakTopicSet.add(t.id);
              if (coh.id === requestedId) {
                const agg = topicAgg.get(t.id)!;
                if (status === 'gap') agg.gapStudents += 1;
                else if (status === 'review') agg.reviewStudents += 1;
                else if (status === 'mastered') agg.masteredStudents += 1;
                else agg.untestedStudents += 1;
                if (rec && rec.attempts > 0) {
                  agg.totalScore += rec.score;
                  agg.scoredCount += 1;
                }
              }
            }
          }

          if (coh.id === requestedId) {
            const cal = await db.getActivityCalendar(st.id, 28);
            const streak = computeStreak(cal);
            const lastDay = [...cal].reverse().find((d) => d.actions > 0)?.date ?? null;
            selectedStudents.push({
              id: st.id,
              name: st.name,
              email: st.email,
              semester: st.semester,
              overallMastery: stats.overallMastery,
              examReadiness: stats.examReadiness,
              dsaReadiness: stats.dsaReadiness,
              weakGaps: stats.gapCount,
              currentStreak: streak.current,
              lastActive: lastDay,
            });
          }
        }

        const n = students.length;
        cohortSummaries.push({
          ...coh,
          studentCount: n,
          averageMastery: n > 0 ? Math.round(sumMastery / n) : 0,
          averageExamReadiness: n > 0 ? Math.round(sumExam / n) : 0,
          averageDsaReadiness: n > 0 ? Math.round(sumDsa / n) : 0,
          weakTopicCount: weakTopicSet.size,
        });
      }

      const topicGapMatrix: TeacherOverview['topicGapMatrix'] = selectedCohortSyllabus
        ? selectedCohortSyllabus.topics.map((t) => {
            const agg = topicAgg.get(t.id)!;
            return {
              topicId: t.id,
              topicTitle: t.title,
              unitNumber: t.unitNumber,
              examWeight: t.examWeight,
              averageScore: agg.scoredCount > 0 ? Math.round(agg.totalScore / agg.scoredCount) : 0,
              gapStudents: agg.gapStudents,
              reviewStudents: agg.reviewStudents,
              masteredStudents: agg.masteredStudents,
              untestedStudents: agg.untestedStudents,
            };
          })
        : [];

      selectedStudents.sort((a, b) => b.weakGaps - a.weakGaps || a.overallMastery - b.overallMastery);

      const payload: TeacherOverview = {
        cohorts: cohortSummaries,
        selectedCohortId: requestedId,
        topicGapMatrix,
        students: selectedStudents,
      };
      res.json(payload);
    },
  );

  app.post(
    '/api/teacher/cohorts',
    requireAuth,
    requireRole('teacher'),
    async (req: AuthedRequest, res) => {
      const parsed = z
        .object({
          name: z.string().trim().min(2).max(80),
          syllabusId: z.string().trim().min(1),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid cohort details.' });
        return;
      }
      const syl = await db.getSyllabusById(parsed.data.syllabusId);
      if (!syl) {
        res.status(404).json({ error: 'Selected syllabus not found.' });
        return;
      }
      const cohort = {
        id: `coh-${crypto.randomBytes(5).toString('hex')}`,
        teacherId: req.auth!.sub,
        name: parsed.data.name,
        code: buildCohortCode(syl.code),
        syllabusId: syl.id,
        syllabusCode: syl.code,
        syllabusTitle: syl.title,
        createdAt: new Date().toISOString(),
      };
      await db.createCohort(cohort);
      res.status(201).json({ cohort });
    },
  );

  // Unknown API routes return clean JSON 404 rather than SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CourseGraph server running on http://0.0.0.0:${PORT} (${getStorageMode()} store)`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
