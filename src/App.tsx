import { useCallback, useEffect, useState } from 'react';
import type { Syllabus, UserRole } from '../shared/types';
import { AuthProvider, useAuth } from './context/AuthContext';
import { api } from './lib/api';
import { AppShell, type WorkspaceTab } from './components/AppShell';
import { AuthPanel } from './components/AuthPanel';
import { LandingView } from './components/LandingView';
import { DashboardView } from './components/DashboardView';
import { RoadmapView } from './components/RoadmapView';
import { SyllabusManagerView } from './components/SyllabusManagerView';
import { QuizView } from './components/QuizView';
import { LessonView } from './components/LessonView';
import { TeacherView } from './components/TeacherView';

function WorkspaceApp() {
  const { user, logout } = useAuth();
  const [authModal, setAuthModal] = useState<{ mode: 'login' | 'register'; role: UserRole } | null>(
    null,
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');
  const [syllabi, setSyllabi] = useState<Syllabus[]>([]);
  const [enrolledIds, setEnrolledIds] = useState<string[]>([]);
  const [selectedSyllabusId, setSelectedSyllabusId] = useState<string>('rgpv-cs-402');
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [quizTarget, setQuizTarget] = useState<{ syllabusId: string; topicIds?: string[] } | null>(
    null,
  );

  const loadSyllabi = useCallback(async () => {
    if (!user) return;
    try {
      const res = await api.listSyllabi();
      setSyllabi(res.syllabi);
      setEnrolledIds(res.enrolledIds);
      if (res.syllabi.length > 0) {
        setSelectedSyllabusId((prev) => {
          if (res.syllabi.some((s) => s.id === prev)) return prev;
          const firstEnrolled = res.enrolledIds[0];
          return firstEnrolled && res.syllabi.some((s) => s.id === firstEnrolled)
            ? firstEnrolled
            : res.syllabi[0].id;
        });
      }
    } catch {
      // Handled per view when needed.
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      setActiveTab(user.role === 'teacher' ? 'teacher' : 'dashboard');
      void loadSyllabi();
    }
  }, [user, loadSyllabi]);

  function handleOpenAuth(mode: 'login' | 'register', role: UserRole = 'student') {
    setAuthModal({ mode, role });
  }

  function handleAuthSuccess(role: UserRole) {
    setAuthModal(null);
    setActiveTab(role === 'teacher' ? 'teacher' : 'dashboard');
  }

  function handleOpenRoadmap(syllabusId: string) {
    setSelectedSyllabusId(syllabusId);
    setActiveTab('roadmap');
  }

  function handleStartQuiz(syllabusId: string, topicIds?: string[]) {
    setSelectedSyllabusId(syllabusId);
    setQuizTarget({ syllabusId, topicIds });
    setActiveTab('quiz');
  }

  function handleOpenLesson(syllabusId: string, topicId: string) {
    setSelectedSyllabusId(syllabusId);
    setSelectedTopicId(topicId);
    setActiveTab('lesson');
  }

  if (!user) {
    return (
      <>
        <LandingView
          onOpenAuth={handleOpenAuth}
          onSelectPreviewSyllabus={(id) => {
            setSelectedSyllabusId(id);
            handleOpenAuth('register', 'student');
          }}
        />
        {authModal && (
          <AuthPanel
            initialMode={authModal.mode}
            initialRole={authModal.role}
            onClose={() => setAuthModal(null)}
            onSuccess={handleAuthSuccess}
          />
        )}
      </>
    );
  }

  const activeSyllabus = syllabi.find((s) => s.id === selectedSyllabusId);
  const breadcrumbMap: Record<WorkspaceTab, string> = {
    dashboard: 'Workspace / Progress & Streak Dashboard',
    roadmap: `Workspace / Knowledge Map${activeSyllabus ? ` / ${activeSyllabus.code}` : ''}`,
    syllabi: 'Workspace / Syllabi & Upload',
    quiz: `Workspace / Adaptive Diagnostic${activeSyllabus ? ` / ${activeSyllabus.code}` : ''}`,
    lesson: `Workspace / Micro-Lessons${activeSyllabus ? ` / ${activeSyllabus.code}` : ''}`,
    teacher: 'Faculty / Cohorts & Topic Gaps',
  };

  return (
    <AppShell
      user={user}
      activeTab={activeTab}
      breadcrumb={breadcrumbMap[activeTab]}
      onNavigate={(tab) => {
        if (tab === 'lesson' && !selectedTopicId && activeSyllabus?.topics[0]) {
          setSelectedTopicId(activeSyllabus.topics[0].id);
        }
        setActiveTab(tab);
      }}
      onLogout={() => {
        logout();
        setQuizTarget(null);
      }}
    >
      {activeTab === 'dashboard' && (
        <DashboardView
          onOpenRoadmap={handleOpenRoadmap}
          onStartQuiz={handleStartQuiz}
          onOpenLesson={handleOpenLesson}
          onOpenSyllabi={() => setActiveTab('syllabi')}
        />
      )}

      {activeTab === 'roadmap' && (
        <RoadmapView
          syllabi={syllabi}
          selectedSyllabusId={selectedSyllabusId}
          onSelectSyllabus={setSelectedSyllabusId}
          onStartQuiz={handleStartQuiz}
          onOpenLesson={handleOpenLesson}
        />
      )}

      {activeTab === 'syllabi' && (
        <SyllabusManagerView
          syllabi={syllabi}
          enrolledIds={enrolledIds}
          onChanged={loadSyllabi}
          onOpenRoadmap={handleOpenRoadmap}
        />
      )}

      {activeTab === 'quiz' && quizTarget && (
        <QuizView
          syllabusId={quizTarget.syllabusId}
          topicIds={quizTarget.topicIds}
          onExitToRoadmap={() => handleOpenRoadmap(quizTarget.syllabusId)}
          onOpenLesson={handleOpenLesson}
        />
      )}

      {activeTab === 'lesson' && (
        <LessonView
          syllabi={syllabi}
          syllabusId={selectedSyllabusId}
          topicId={selectedTopicId || activeSyllabus?.topics[0]?.id || ''}
          onSelectTarget={(sId, tId) => {
            setSelectedSyllabusId(sId);
            setSelectedTopicId(tId);
          }}
          onBackToRoadmap={() => handleOpenRoadmap(selectedSyllabusId)}
          onStartTopicQuiz={(sId, tId) => handleStartQuiz(sId, [tId])}
        />
      )}

      {activeTab === 'teacher' && user.role === 'teacher' && (
        <TeacherView syllabi={syllabi} />
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <WorkspaceApp />
    </AuthProvider>
  );
}
