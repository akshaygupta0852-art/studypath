export type UserRole = 'student' | 'teacher';

export type TopicStatus = 'untested' | 'gap' | 'review' | 'mastered';

export type PracticeTrack = 'exam' | 'dsa' | 'both';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  university: string;
  branch: string;
  semester: number;
  cohortCodes: string[];
  createdAt: string;
}

export interface SyllabusTopic {
  id: string;
  unitNumber: number;
  unitTitle: string;
  title: string;
  summary: string;
  estimatedMinutes: number;
  examWeight: 'High' | 'Medium' | 'Low';
  track: PracticeTrack;
  prerequisites: string[];
  keyConcepts: string[];
}

export interface Syllabus {
  id: string;
  code: string;
  title: string;
  university: string;
  branch: string;
  semester: number;
  description: string;
  source: 'catalog' | 'custom';
  ownerId?: string;
  createdAt: string;
  topics: SyllabusTopic[];
}

export interface TopicProgressRecord {
  userId: string;
  syllabusId: string;
  topicId: string;
  score: number; // 0..100
  attempts: number;
  correctCount: number;
  totalQuestions: number;
  status: TopicStatus;
  completedPracticeIds: string[];
  lastPracticedAt: string | null;
}

export interface RoadmapTopicNode extends SyllabusTopic {
  score: number;
  attempts: number;
  status: TopicStatus;
  lastPracticedAt: string | null;
  completedPracticeCount: number;
  prerequisitesMet: boolean;
}

export interface RoadmapResponse {
  syllabus: Syllabus;
  nodes: RoadmapTopicNode[];
  stats: {
    totalTopics: number;
    masteredCount: number;
    reviewCount: number;
    gapCount: number;
    untestedCount: number;
    examReadiness: number;
    dsaReadiness: number;
    overallMastery: number;
  };
}

export interface QuizQuestionPublic {
  id: string;
  topicId: string;
  topicTitle: string;
  difficulty: 'Foundation' | 'Intermediate' | 'Interview';
  track: PracticeTrack;
  prompt: string;
  codeSnippet?: string;
  options: string[];
}

export interface QuizQuestionStored extends QuizQuestionPublic {
  correctIndex: number;
  explanation: string;
}

export interface QuizSession {
  id: string;
  userId: string;
  syllabusId: string;
  focusLabel: string;
  createdAt: string;
  questions: QuizQuestionPublic[];
}

export interface QuizSubmissionResult {
  attemptId: string;
  syllabusId: string;
  scorePercent: number;
  correctCount: number;
  totalQuestions: number;
  streakDays: number;
  feedback: Array<{
    questionId: string;
    topicId: string;
    topicTitle: string;
    prompt: string;
    options: string[];
    selectedIndex: number;
    correctIndex: number;
    isCorrect: boolean;
    explanation: string;
  }>;
  updatedTopics: Array<{
    topicId: string;
    status: TopicStatus;
    score: number;
  }>;
}

export interface PracticeProblem {
  id: string;
  title: string;
  kind: 'University Exam Question' | 'Coding / DSA Problem' | 'Viva / Short Answer';
  difficulty: 'Easy' | 'Medium' | 'Hard';
  prompt: string;
  hint: string;
  solutionOutline: string;
  timeComplexity?: string;
  spaceComplexity?: string;
}

export interface MicroLesson {
  id: string;
  userId: string;
  syllabusId: string;
  topicId: string;
  topicTitle: string;
  unitLabel: string;
  headline: string;
  coreIdea: string;
  readMinutes: number;
  sections: Array<{
    heading: string;
    body: string;
    keyTakeaway: string;
  }>;
  workedExample: {
    title: string;
    problem: string;
    walkthrough: string[];
    complexityOrResult: string;
  };
  examTips: string[];
  commonPitfalls: string[];
  practiceProblems: PracticeProblem[];
  completedPracticeIds: string[];
  createdAt: string;
}

export interface ActivityDay {
  date: string; // YYYY-MM-DD
  actions: number;
  minutes: number;
}

export interface DashboardSummary {
  storageMode: 'mongodb' | 'local';
  user: UserProfile;
  streak: {
    current: number;
    longest: number;
    activeToday: boolean;
    totalMinutesWeek: number;
  };
  readiness: {
    examReadiness: number;
    dsaReadiness: number;
    overallMastery: number;
    topicsMastered: number;
    topicsTracked: number;
    weakGaps: number;
  };
  enrolledSyllabi: Array<{
    id: string;
    code: string;
    title: string;
    semester: number;
    masteredCount: number;
    gapCount: number;
    totalTopics: number;
    examReadiness: number;
    dsaReadiness: number;
  }>;
  priorityGaps: Array<{
    syllabusId: string;
    syllabusCode: string;
    topicId: string;
    topicTitle: string;
    unitNumber: number;
    status: TopicStatus;
    score: number;
    track: PracticeTrack;
    examWeight: 'High' | 'Medium' | 'Low';
  }>;
  activityCalendar: ActivityDay[];
  recentAttempts: Array<{
    id: string;
    syllabusId: string;
    syllabusCode: string;
    focusLabel: string;
    scorePercent: number;
    correctCount: number;
    totalQuestions: number;
    submittedAt: string;
  }>;
}

export interface Cohort {
  id: string;
  teacherId: string;
  name: string;
  code: string;
  syllabusId: string;
  syllabusCode: string;
  syllabusTitle: string;
  createdAt: string;
}

export interface TeacherOverview {
  cohorts: Array<
    Cohort & {
      studentCount: number;
      averageMastery: number;
      averageExamReadiness: number;
      averageDsaReadiness: number;
      weakTopicCount: number;
    }
  >;
  selectedCohortId: string | null;
  topicGapMatrix: Array<{
    topicId: string;
    topicTitle: string;
    unitNumber: number;
    examWeight: 'High' | 'Medium' | 'Low';
    averageScore: number;
    gapStudents: number;
    reviewStudents: number;
    masteredStudents: number;
    untestedStudents: number;
  }>;
  students: Array<{
    id: string;
    name: string;
    email: string;
    semester: number;
    overallMastery: number;
    examReadiness: number;
    dsaReadiness: number;
    weakGaps: number;
    currentStreak: number;
    lastActive: string | null;
  }>;
}
