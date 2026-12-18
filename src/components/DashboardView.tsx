import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Flame,
  Loader2,
  Play,
  Plus,
  Users,
} from 'lucide-react';
import type { DashboardSummary } from '../../shared/types';
import { api } from '../lib/api';
import { StatusLabel } from './StatusLabel';

function ReadinessRing({
  value,
  label,
  sublabel,
  accentHex,
}: {
  value: number;
  label: string;
  sublabel: string;
  accentHex: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const r = 42;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  return (
    <div className="flex items-center gap-5">
      <svg className="w-24 h-24 shrink-0 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={r} fill="none" stroke="#E2E8F0" strokeWidth="8" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={accentHex}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.7s cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
        <text
          x="50"
          y="54"
          textAnchor="middle"
          className="fill-slate-900 font-mono font-semibold text-base"
          transform="rotate(90 50 50)"
        >
          {clamped}%
        </text>
      </svg>
      <div>
        <p className="font-display text-base font-semibold text-ink">{label}</p>
        <p className="text-xs text-ink-secondary mt-1 leading-relaxed">{sublabel}</p>
      </div>
    </div>
  );
}

export function DashboardView({
  onOpenRoadmap,
  onStartQuiz,
  onOpenLesson,
  onOpenSyllabi,
}: {
  onOpenRoadmap: (syllabusId: string) => void;
  onStartQuiz: (syllabusId: string, topicIds?: string[]) => void;
  onOpenLesson: (syllabusId: string, topicId: string) => void;
  onOpenSyllabi: () => void;
}) {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cohortInput, setCohortInput] = useState('');
  const [cohortFeedback, setCohortFeedback] = useState<string | null>(null);
  const [joiningCohort, setJoiningCohort] = useState(false);

  async function loadDashboard() {
    setLoading(true);
    setError(null);
    try {
      const summary = await api.getDashboard();
      setData(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDashboard();
  }, []);

  async function handleJoinCohort(e: FormEvent) {
    e.preventDefault();
    if (!cohortInput.trim()) return;
    setJoiningCohort(true);
    setCohortFeedback(null);
    try {
      const res = await api.joinCohort(cohortInput.trim());
      setCohortFeedback(`Joined ${res.cohort.name} (${res.cohort.syllabusCode}).`);
      setCohortInput('');
      await loadDashboard();
    } catch (err) {
      setCohortFeedback(err instanceof Error ? err.message : 'Could not join cohort.');
    } finally {
      setJoiningCohort(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="h-32 bg-surface border border-line rounded-xl" />
          <div className="h-32 bg-surface border border-line rounded-xl" />
          <div className="h-32 bg-surface border border-line rounded-xl" />
        </div>
        <div className="h-64 bg-surface border border-line rounded-xl" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-surface border border-line rounded-xl p-6">
        <p className="text-sm text-gap">{error || 'Dashboard data unavailable.'}</p>
        <button
          type="button"
          onClick={loadDashboard}
          className="mt-4 px-4 py-2 text-xs font-medium text-white bg-cobalt rounded-lg hover:bg-cobalt-hover"
        >
          Retry
        </button>
      </div>
    );
  }

  const primarySyllabus = data.enrolledSyllabi[0];

  return (
    <div className="space-y-8">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-line">
        <div>
          <p className="text-xs text-ink-muted">
            {data.user.university} · {data.user.branch} · Semester {data.user.semester}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink mt-1">
            Welcome back, {data.user.name.split(' ')[0]}
          </h1>
        </div>
        {primarySyllabus && (
          <button
            type="button"
            onClick={() => onStartQuiz(primarySyllabus.id)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-cobalt hover:bg-cobalt-hover rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Play className="w-4 h-4" />
            <span>Start Diagnostic ({primarySyllabus.code})</span>
          </button>
        )}
      </div>

      {/* Readiness & Streak Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-surface border border-line rounded-xl p-6">
          <ReadinessRing
            value={data.readiness.examReadiness}
            label="Semester Exam Readiness"
            sublabel="Weighted by unit exam priority across enrolled syllabi."
            accentHex="#1D4ED8"
          />
        </div>

        <div className="bg-surface border border-line rounded-xl p-6">
          <ReadinessRing
            value={data.readiness.dsaReadiness}
            label="Coding & DSA Readiness"
            sublabel="Tracks problem-solving topics aligned to technical interviews."
            accentHex="#047857"
          />
        </div>

        <div className="bg-surface border border-line rounded-xl p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-ink-muted">Daily study streak</p>
              <p className="font-mono text-3xl font-bold text-ink tabular-nums mt-1">
                {data.streak.current} {data.streak.current === 1 ? 'day' : 'days'}
              </p>
            </div>
            <Flame
              className={`w-6 h-6 ${data.streak.current > 0 ? 'text-amber-600' : 'text-slate-300'}`}
              aria-hidden="true"
            />
          </div>
          <div className="flex items-center gap-4 text-xs text-ink-secondary pt-4 mt-4 border-t border-line tabular-nums">
            <span>Longest: {data.streak.longest}d</span>
            <span aria-hidden="true">·</span>
            <span>This week: {data.streak.totalMinutesWeek} min</span>
          </div>
        </div>
      </div>

      {/* Priority Gap Queue + 28-Day Streak Calendar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-surface border border-line rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-ink">
                Priority knowledge gaps
              </h2>
              <p className="text-xs text-ink-secondary mt-0.5">
                High-weight weak or untested topics ordered for maximum score impact.
              </p>
            </div>
            <span className="text-xs font-mono text-ink-muted tabular-nums whitespace-nowrap">
              {data.readiness.topicsMastered}/{data.readiness.topicsTracked} mastered
            </span>
          </div>

          {data.priorityGaps.length === 0 ? (
            <div className="py-10 text-center text-sm text-ink-secondary border-t border-line">
              Every topic across your enrolled syllabi is currently mastered.
            </div>
          ) : (
            <div className="divide-y divide-line border-t border-line">
              {data.priorityGaps.map((gap) => (
                <div
                  key={`${gap.syllabusId}-${gap.topicId}`}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                      <span className="font-mono font-medium text-ink-secondary">
                        {gap.syllabusCode} · U{gap.unitNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{gap.examWeight} exam weight</span>
                      <span aria-hidden="true">·</span>
                      <StatusLabel status={gap.status} score={gap.score} compact />
                    </div>
                    <p className="text-sm font-medium text-ink mt-1 truncate">{gap.topicTitle}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenLesson(gap.syllabusId, gap.topicId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-cobalt bg-cobalt-wash hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Micro-Lesson</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartQuiz(gap.syllabusId, [gap.topicId])}
                      className="px-3 py-1.5 text-xs font-medium text-ink-secondary border border-line hover:border-line-strong rounded-md transition-colors whitespace-nowrap"
                    >
                      Quiz
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          {/* 28-Day Heatmap */}
          <div className="bg-surface border border-line rounded-xl p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-lg font-semibold text-ink">28-day consistency</h2>
              <span className="text-xs text-ink-muted">
                {data.streak.activeToday ? 'Logged today' : 'Practice today to extend'}
              </span>
            </div>
            <div className="grid grid-cols-7 gap-2" role="list" aria-label="28-day study activity">
              {data.activityCalendar.map((day) => {
                const intensity =
                  day.actions === 0
                    ? 'bg-slate-100'
                    : day.actions === 1
                      ? 'bg-blue-200'
                      : day.actions === 2
                        ? 'bg-blue-400'
                        : 'bg-cobalt';
                return (
                  <div
                    key={day.date}
                    role="listitem"
                    title={`${day.date}: ${day.actions} session(s), ${day.minutes} min`}
                    className={`aspect-square rounded-md ${intensity} transition-transform hover:scale-105`}
                  />
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[11px] text-ink-muted mt-3">
              <span>4 weeks ago</span>
              <div className="flex items-center gap-1.5">
                <span>Less</span>
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-100 inline-block" />
                <span className="w-2.5 h-2.5 rounded-xs bg-blue-200 inline-block" />
                <span className="w-2.5 h-2.5 rounded-xs bg-blue-400 inline-block" />
                <span className="w-2.5 h-2.5 rounded-xs bg-cobalt inline-block" />
                <span>More</span>
              </div>
            </div>
          </div>

          {/* Join Faculty Cohort */}
          <div className="bg-surface border border-line rounded-xl p-6">
            <div className="flex items-center gap-2 text-ink mb-1">
              <Users className="w-4 h-4 text-cobalt" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold">Join a faculty class</h2>
            </div>
            <p className="text-xs text-ink-secondary">
              Enter the code shared by your instructor to sync syllabus gaps with your section.
            </p>
            <form onSubmit={handleJoinCohort} className="flex gap-2 mt-3">
              <input
                type="text"
                value={cohortInput}
                onChange={(e) => setCohortInput(e.target.value.toUpperCase())}
                placeholder="CS402-A1B2"
                className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-surface border border-line rounded-lg focus:border-cobalt focus:outline-none"
              />
              <button
                type="submit"
                disabled={joiningCohort || !cohortInput.trim()}
                className="px-3.5 py-2 text-xs font-medium text-white bg-ink hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {joiningCohort ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Join'}
              </button>
            </form>
            {cohortFeedback && (
              <p className="text-xs text-ink-secondary mt-2">{cohortFeedback}</p>
            )}
            {data.user.cohortCodes.length > 0 && (
              <p className="text-xs text-ink-muted mt-3 font-mono">
                Enrolled cohorts: {data.user.cohortCodes.join(' · ')}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Enrolled Courses */}
      <section>
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 className="font-display text-lg font-semibold text-ink">Enrolled syllabi</h2>
          <button
            type="button"
            onClick={onOpenSyllabi}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-cobalt hover:text-cobalt-hover whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add or upload syllabus</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {data.enrolledSyllabi.map((syl) => (
            <button
              key={syl.id}
              type="button"
              onClick={() => onOpenRoadmap(syl.id)}
              className="text-left bg-surface border border-line hover:border-cobalt/60 rounded-xl p-5 transition-colors group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-ink-muted">
                  <span className="font-mono font-medium text-ink-secondary">
                    {syl.code} · Sem {syl.semester}
                  </span>
                  <span className="tabular-nums">
                    {syl.masteredCount}/{syl.totalTopics} mastered
                  </span>
                </div>
                <h3 className="font-display text-base font-semibold text-ink mt-2 group-hover:text-cobalt transition-colors">
                  {syl.title}
                </h3>
                <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-line text-xs">
                  <div>
                    <p className="text-ink-muted">Exam readiness</p>
                    <p className="font-mono font-semibold text-ink tabular-nums mt-0.5">
                      {syl.examReadiness}%
                    </p>
                  </div>
                  <div>
                    <p className="text-ink-muted">DSA readiness</p>
                    <p className="font-mono font-semibold text-ink tabular-nums mt-0.5">
                      {syl.dsaReadiness}%
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs mt-4 pt-3 border-t border-line">
                <span className={syl.gapCount > 0 ? 'text-gap font-medium' : 'text-ink-muted'}>
                  {syl.gapCount > 0 ? `${syl.gapCount} weak gap(s)` : 'No critical gaps'}
                </span>
                <span className="inline-flex items-center gap-1 text-cobalt font-medium">
                  Roadmap <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Recent Quiz History */}
      {data.recentAttempts.length > 0 && (
        <section className="bg-surface border border-line rounded-xl p-6">
          <h2 className="font-display text-lg font-semibold text-ink mb-4">Recent diagnostics</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-ink-muted border-b border-line">
                  <th className="py-2.5 pr-4 font-medium">Course</th>
                  <th className="py-2.5 pr-4 font-medium">Assessment</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Score</th>
                  <th className="py-2.5 font-medium text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.recentAttempts.map((att) => (
                  <tr key={att.id} className="hover:bg-canvas/70 transition-colors">
                    <td className="py-3 pr-4 font-mono text-xs text-ink-secondary whitespace-nowrap">
                      {att.syllabusCode}
                    </td>
                    <td className="py-3 pr-4 text-ink">{att.focusLabel}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={
                          att.scorePercent >= 78
                            ? 'text-mastered font-medium'
                            : att.scorePercent >= 52
                              ? 'text-review font-medium'
                              : 'text-gap font-medium'
                        }
                      >
                        {att.scorePercent}%
                      </span>{' '}
                      <span className="text-xs text-ink-muted">
                        ({att.correctCount}/{att.totalQuestions})
                      </span>
                    </td>
                    <td className="py-3 text-right text-xs text-ink-muted tabular-nums whitespace-nowrap">
                      {new Date(att.submittedAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
