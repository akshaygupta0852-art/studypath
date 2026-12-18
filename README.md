# CourseGraph

Curriculum-locked adaptive roadmaps, diagnostic quizzes, micro-lessons, and dual exam/DSA readiness tracking for regional engineering students and faculty (preloaded with RGPV Bhopal B.Tech CSE syllabi).

## Overview

Students in regional universities often juggle rigid semester syllabi, fragmented video playlists, and technical interview prep with no single view of their learning gaps. **CourseGraph** connects every step into one structured loop:

1. **Select or upload a syllabus** — Enroll in preloaded RGPV CSE courses (`CS-303`, `CS-402`, `CS-405`, `CS-502`) or upload a custom syllabus PDF, image, or text outline to extract sequential units, prerequisites, exam weightage, and DSA relevance.
2. **Diagnose learning gaps** — Run adaptive, curriculum-locked diagnostic quizzes graded strictly on the server.
3. **Follow the visual roadmap** — Inspect unit-by-unit mastery states (**Mastered**, **Needs Review**, **Weak Gap**, **Not Tested**) with GSAP-animated dependency connectors and status filters.
4. **Close gaps with micro-lessons** — Generate focused lessons anchored to the selected topic, complete with worked walkthroughs, semester exam tips, common pitfalls, and 3 curated practice problems (university exam, coding/DSA, and viva/short answer).
5. **Track readiness & streaks** — Monitor separate readiness indices for semester exams and coding interviews alongside a 28-day consistency calendar.
6. **Faculty cohort analytics** — Teachers can create class sections with short join codes and inspect topic-level gap distributions across enrolled students.

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, GSAP (roadmap & scroll animations), Lucide icons
- **Backend**: Node.js, Express, Zod validation, `tsx` (dev) / `esbuild` (production bundle)
- **Database**: MongoDB Atlas (`mongodb` driver) when `MONGODB_URI` is configured, with automatic fallback to a local JSON file store (`data/app-store.json`) for quick local preview
- **AI**: `@google/genai` server-side Interactions API (`gemini-helium`) with structured JSON schemas for syllabus parsing, adaptive quiz generation, and micro-lessons
- **Auth**: `crypto.scrypt` salted password hashing with timing-safe verification and HMAC-SHA256 signed Bearer session tokens held in client memory

## Project Structure

```text
├── server.ts                 # Express API server + Vite dev middleware
├── server/
│   ├── ai.ts                 # Server-side Gemini Interactions API helpers
│   ├── auth.ts               # Password hashing, JWT signing, auth/role middleware
│   ├── catalog.ts            # Preloaded RGPV B.Tech CSE syllabus templates
│   └── db.ts                 # Dual-driver MongoDB Atlas / local JSON store
├── shared/
│   └── types.ts              # Shared TypeScript interfaces
├── src/
│   ├── App.tsx               # Root workspace & landing shell
│   ├── index.css             # Tailwind v4 theme tokens & typography
│   ├── context/AuthContext.tsx
│   ├── lib/api.ts            # Typed API client (in-memory Bearer token)
│   └── components/           # Landing, Auth, Dashboard, Roadmap, Syllabus, Quiz, Lesson, Teacher views
├── .env.example              # Environment variable template
├── index.html
├── metadata.json
└── package.json
```

## Getting Started

### Prerequisites

- **Node.js** 20+ and **npm**
- A **Gemini API key** (for syllabus parsing, quiz generation, and micro-lessons)
- Optional: a **MongoDB Atlas** cluster URI (otherwise data is stored locally in `data/app-store.json`)

### Local Setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   Copy `.env.example` to `.env` and fill in your values:

   ```bash
   cp .env.example .env
   ```

   | Variable | Required | Description |
   | --- | --- | --- |
   | `GEMINI_API_KEY` | Yes (for AI features) | Server-side Gemini API key used by `@google/genai` |
   | `MONGODB_URI` | Optional | MongoDB Atlas connection string (`mongodb+srv://...`). Leave empty to use `data/app-store.json`. |
   | `MONGODB_DB_NAME` | Optional | Custom MongoDB database name (defaults to `coursegraph`) |
   | `SESSION_SECRET` | Optional | Secret used to sign session tokens (defaults to a per-process random key) |
   | `APP_URL` | Optional | Public URL of the hosted application |

3. **Start the development server**

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000` in your browser.

### Production Build

```bash
npm run build
npm start
```

## Key API Routes

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server health, storage mode, and AI configuration status |
| `GET` | `/api/catalog` | Public | Preloaded RGPV syllabus templates |
| `POST` | `/api/auth/register` | Public | Create a `student` or `teacher` account |
| `POST` | `/api/auth/login` | Public | Sign in and receive a signed Bearer token |
| `GET` | `/api/auth/me` | Auth | Current user profile |
| `POST` | `/api/auth/join-cohort` | Auth | Student joins a faculty cohort via join code |
| `GET` | `/api/syllabi` | Auth | List catalog templates and user-uploaded syllabi |
| `POST` | `/api/syllabi/parse-upload` | Auth | Parse pasted text, PDF, or image syllabus via Gemini |
| `POST` | `/api/syllabi/enroll` | Auth | Enroll in a syllabus |
| `DELETE` | `/api/syllabi/:id` | Auth | Delete a custom syllabus owned by the user |
| `GET` | `/api/roadmap/:syllabusId` | Auth | Syllabus units merged with per-topic mastery status |
| `POST` | `/api/quiz/generate` | Auth | Generate an adaptive or topic-focused diagnostic quiz |
| `POST` | `/api/quiz/submit` | Auth | Grade answers server-side and update mastery & streak |
| `POST` | `/api/lessons/generate` | Auth | Fetch cached or generate a curriculum-locked micro-lesson |
| `POST` | `/api/lessons/:lessonId/practice` | Auth | Mark a practice problem complete and update progress |
| `GET` | `/api/dashboard` | Auth | Readiness indices, streak, 28-day heatmap, and gap queue |
| `GET` | `/api/teacher/overview` | Teacher | Cohort topic-gap matrix and enrolled student readiness |
| `POST` | `/api/teacher/cohorts` | Teacher | Create a new cohort with a unique join code |

## License

Apache-2.0
