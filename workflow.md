# CourseGraph — System & User Workflows

This document outlines how CourseGraph processes authentication, syllabi, adaptive diagnostics, knowledge-gap roadmaps, micro-lessons, and faculty cohort analytics end to end.

---

## 1. High-Level Architecture

```text
React 19 + Tailwind + GSAP (src/)
   │  Authorization: Bearer <token> (stored in JS memory)
   ▼
Express API Server (server.ts)
   ├── Auth & RBAC Middleware (server/auth.ts)   ── scrypt + HMAC-SHA256 JWT
   ├── Input Validation (zod)
   ├── Gemini Interactions API (server/ai.ts)    ── @google/genai (gemini-helium, JSON schema)
   └── Persistence Layer (server/db.ts)
          ├── MongoDB Atlas (when MONGODB_URI is valid)
          └── Local JSON store (data/app-store.json fallback)
```

- All AI calls and quiz grading execute on the server so `GEMINI_API_KEY` never reaches the browser and quiz scores cannot be tampered with client-side.
- In development (`npm run dev`), Express mounts Vite middleware on port `3000`. In production (`npm run build && npm start`), Express serves the compiled `dist/` assets and `/api/*` routes from `server.js`.

---

## 2. Authentication & Session Workflow

1. **Registration (`POST /api/auth/register`)**
   - Validates fields with Zod (`student` or `teacher` role, university, branch, semester, optional cohort join code).
   - Generates a random 16-byte salt and hashes the password with `crypto.scryptSync`.
   - **Students** are automatically enrolled in a matching semester template from `server/catalog.ts` (and in a cohort's syllabus if a valid join code is provided).
   - **Teachers** receive a starter cohort (e.g., `CS-402 Section A`) with a unique join code (`CODE-XXXX`).
2. **Sign In (`POST /api/auth/login`)**
   - Verifies password hashes with `crypto.timingSafeEqual`.
   - Returns a 7-day HMAC-SHA256 signed Bearer token (`SESSION_SECRET` env var, or a per-process random key if unset) plus a sanitized user profile.
3. **Session Handling**
   - `src/lib/api.ts` holds the token strictly in JavaScript memory (never `localStorage` or `sessionStorage`).
   - Protected routes pass through `requireAuth`; faculty routes also require `requireRole('teacher')`.

---

## 3. Student Learning Loop

### Step A — Syllabus Selection or Upload
- **Preloaded RGPV Templates**: `GET /api/catalog` returns `CS-303`, `CS-402`, `CS-405`, and `CS-502`. Enrolling (`POST /api/syllabi/enroll`) initializes roadmap access.
- **Custom Upload (`POST /api/syllabi/parse-upload`)**:
  1. Accepts pasted unit text or an attached file (`PDF`, `PNG`, `JPG`, `WebP`, `TXT`, up to 4 MB in the UI).
  2. Sends the content to `parseSyllabusWithAI` in `server/ai.ts` using a strict JSON Schema `response_format`.
  3. Sanitizes slugs, validates prerequisite references so they only point to earlier extracted topics, stores the syllabus with `ownerId`, and auto-enrolls the student.

### Step B — Adaptive Diagnostic Quiz
1. **Generate (`POST /api/quiz/generate`)**:
   - **Adaptive mode** prioritizes topics in order: `gap` → `untested` → `review` → `mastered` (lowest score first within each tier).
   - **Focused mode** locks generation to explicitly selected `topicIds`.
   - Calls `generateDiagnosticQuizWithAI` and stores the full answer key and explanations server-side in `quizSessions`.
   - Returns only public question fields (omitting `correctIndex` and `explanation`).
2. **Submit & Grade (`POST /api/quiz/submit`)**:
   - Confirms ownership and rejects duplicate submissions (`409`).
   - Grades every answer server-side against the stored quiz session.
   - Updates each tested topic's mastery score:
     - First attempt: `sessionPercent`
     - Subsequent attempts: `round(previousScore * 0.4 + sessionPercent * 0.6)`
   - Logs daily study activity for the streak calendar and returns per-question explanations plus updated topic statuses.

### Step C — Visual Knowledge-Gap Roadmap (`GET /api/roadmap/:syllabusId`)
- Merges the syllabus unit graph with the student's `topicProgress` records.
- Classifies each topic:
  - `untested` — 0 attempts
  - `gap` — score `< 52`
  - `review` — score `52–77`
  - `mastered` — score `>= 78`
- Calculates readiness indices:
  - **Exam Readiness**: weighted average over `exam` and `both` topics (`High = 3`, `Medium = 2`, `Low = 1`).
  - **DSA Readiness**: average over `dsa` and `both` topics.
- Renders animated unit cards and SVG prerequisite connectors using GSAP (respecting `prefers-reduced-motion`).

### Step D — Curriculum-Locked Micro-Lessons & Practice
1. **Generate or Load (`POST /api/lessons/generate`)**:
   - Returns a cached lesson for `(userId, syllabusId, topicId)` unless `regenerate: true`.
   - Otherwise calls `generateMicroLessonWithAI`, adapting depth based on the student's current score (`< 60%` emphasizes foundations and intuition; `>= 60%` emphasizes edge cases and interview optimization).
   - Produces 3 concept sections, 1 worked walkthrough, exam tips, common pitfalls, and 3 practice problems (`University Exam Question`, `Coding / DSA Problem`, `Viva / Short Answer`).
2. **Complete Practice (`POST /api/lessons/:lessonId/practice`)**:
   - Marks a problem complete (idempotent).
   - For newly completed problems, raises the topic score by `+12` (capped at `100`, starting from `35` if untested), recomputes status, and logs 10 minutes of daily activity.

### Step E — Progress & Streak Dashboard (`GET /api/dashboard`)
- Aggregates enrolled syllabi into overall **Exam Readiness**, **DSA Readiness**, a **Priority Knowledge Gaps** queue (weak/untested high-weight topics first), recent quiz attempts, and a **28-day UTC activity calendar**.
- Computes `current` streak (consecutive active days ending today or yesterday), `longest` streak, and minutes studied in the last 7 days.

---

## 4. Faculty Cohort Workflow

1. **Create Section (`POST /api/teacher/cohorts`)**: Links a class name and syllabus to a generated join code (`CODE-XXXX`).
2. **Student Enrollment (`POST /api/auth/join-cohort`)**: Students enter the join code on their dashboard (or during signup) to join the section and auto-enroll in its syllabus.
3. **Cohort Overview (`GET /api/teacher/overview`)**:
   - Scoped strictly to cohorts owned by the authenticated teacher and students who joined those cohort codes.
   - Computes a per-topic mastery distribution (`mastered`, `review`, `gap`, `untested`) and average score across the section.
   - Ranks enrolled students by weak gap count and overall mastery to surface who needs support before exams.

---

## 5. Database & Fallback Workflow

On server startup (`initDatabase` in `server/db.ts`):

1. Validates `MONGODB_URI` (must start with `mongodb://` or `mongodb+srv://` and must not be a placeholder).
2. Attempts connection with a 2.5s selection/connect timeout.
3. If connected, creates unique indexes on `users`, `cohorts`, `enrollments`, `topicProgress`, and `activity` and runs in `mongodb` mode.
4. If unset or unreachable, closes the client cleanly, logs a concise informational notice, and persists state atomically via temp-file rename to `data/app-store.json` (`local` mode).

---

## 6. Local Development & Deployment Workflow

```text
1. Configure .env   ── cp .env.example .env (add GEMINI_API_KEY and optional MONGODB_URI)
2. Install          ── npm install
3. Run locally      ── npm run dev      (Express + Vite middleware on :3000)
4. Type-check       ── npm run lint     (tsc --noEmit)
5. Build            ── npm run build    (vite build -> dist/, esbuild server.ts -> server.js)
6. Serve production ── npm start        (node server.js)
```
