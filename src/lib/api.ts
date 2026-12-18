import type {
  Cohort,
  DashboardSummary,
  MicroLesson,
  QuizSession,
  QuizSubmissionResult,
  RoadmapResponse,
  Syllabus,
  TeacherOverview,
  UserProfile,
  UserRole,
} from '../../shared/types';

// Keep auth session token strictly in JS memory rather than Web Storage.
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  const res = await fetch(path, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;
  if (!res.ok) {
    const message =
      (data && typeof data === 'object' && 'error' in data && String(data.error)) ||
      `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export const api = {
  getCatalog(): Promise<{ syllabi: Syllabus[] }> {
    return request('/api/catalog');
  },

  register(payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    university: string;
    branch: string;
    semester: number;
    cohortCode?: string;
  }): Promise<{ token: string; user: UserProfile }> {
    return request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { email: string; password: string }): Promise<{ token: string; user: UserProfile }> {
    return request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  me(): Promise<{ user: UserProfile; storageMode: 'mongodb' | 'local' }> {
    return request('/api/auth/me');
  },

  joinCohort(code: string): Promise<{ cohort: Cohort; cohortCodes: string[] }> {
    return request('/api/auth/join-cohort', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  },

  listSyllabi(): Promise<{ syllabi: Syllabus[]; enrolledIds: string[] }> {
    return request('/api/syllabi');
  },

  enrollSyllabus(syllabusId: string): Promise<{ enrolled: boolean; syllabusId: string }> {
    return request('/api/syllabi/enroll', {
      method: 'POST',
      body: JSON.stringify({ syllabusId }),
    });
  },

  parseAndUploadSyllabus(payload: {
    courseCode: string;
    title: string;
    university: string;
    branch: string;
    semester: number;
    rawText?: string;
    fileMimeType?: 'application/pdf' | 'image/png' | 'image/jpeg' | 'image/webp' | 'text/plain';
    fileBase64?: string;
  }): Promise<{ syllabus: Syllabus }> {
    return request('/api/syllabi/parse-upload', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteSyllabus(id: string): Promise<{ deleted: boolean }> {
    return request(`/api/syllabi/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getRoadmap(syllabusId: string): Promise<RoadmapResponse> {
    return request(`/api/roadmap/${encodeURIComponent(syllabusId)}`);
  },

  generateQuiz(payload: {
    syllabusId: string;
    topicIds?: string[];
    questionCount?: number;
    mode?: 'adaptive' | 'focused' | 'full';
  }): Promise<QuizSession> {
    return request('/api/quiz/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  submitQuiz(payload: {
    sessionId: string;
    answers: Record<string, number>;
  }): Promise<QuizSubmissionResult> {
    return request('/api/quiz/submit', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  generateLesson(payload: {
    syllabusId: string;
    topicId: string;
    regenerate?: boolean;
  }): Promise<{ lesson: MicroLesson; cached: boolean }> {
    return request('/api/lessons/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  markPracticeComplete(
    lessonId: string,
    problemId: string,
  ): Promise<{ completedPracticeIds: string[] }> {
    return request(`/api/lessons/${encodeURIComponent(lessonId)}/practice`, {
      method: 'POST',
      body: JSON.stringify({ problemId }),
    });
  },

  getDashboard(): Promise<DashboardSummary> {
    return request('/api/dashboard');
  },

  getTeacherOverview(cohortId?: string): Promise<TeacherOverview> {
    const query = cohortId ? `?cohortId=${encodeURIComponent(cohortId)}` : '';
    return request(`/api/teacher/overview${query}`);
  },

  createCohort(payload: { name: string; syllabusId: string }): Promise<{ cohort: Cohort }> {
    return request('/api/teacher/cohorts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
