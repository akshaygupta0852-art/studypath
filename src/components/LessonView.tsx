import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Play,
  RefreshCw,
} from 'lucide-react';
import type { MicroLesson, Syllabus } from '../../shared/types';
import { api } from '../lib/api';

export function LessonView({
  syllabi,
  syllabusId,
  topicId,
  onSelectTarget,
  onBackToRoadmap,
  onStartTopicQuiz,
}: {
  syllabi: Syllabus[];
  syllabusId: string;
  topicId: string;
  onSelectTarget: (syllabusId: string, topicId: string) => void;
  onBackToRoadmap: () => void;
  onStartTopicQuiz: (syllabusId: string, topicId: string) => void;
}) {
  const [lesson, setLesson] = useState<MicroLesson | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openHints, setOpenHints] = useState<Record<string, boolean>>({});
  const [openSolutions, setOpenSolutions] = useState<Record<string, boolean>>({});
  const [markingId, setMarkingId] = useState<string | null>(null);

  const activeSyllabus = syllabi.find((s) => s.id === syllabusId) ?? syllabi[0];
  const activeTopic =
    activeSyllabus?.topics.find((t) => t.id === topicId) ?? activeSyllabus?.topics[0];

  async function loadLesson(targetSylId: string, targetTopicId: string, regenerate = false) {
    if (!targetSylId || !targetTopicId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.generateLesson({
        syllabusId: targetSylId,
        topicId: targetTopicId,
        regenerate,
      });
      setLesson(res.lesson);
      setOpenHints({});
      setOpenSolutions({});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate micro-lesson.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (activeSyllabus && activeTopic) {
      void loadLesson(activeSyllabus.id, activeTopic.id, false);
    }
  }, [activeSyllabus?.id, activeTopic?.id]);

  async function handleMarkPracticed(problemId: string) {
    if (!lesson) return;
    setMarkingId(problemId);
    try {
      const res = await api.markPracticeComplete(lesson.id, problemId);
      setLesson({ ...lesson, completedPracticeIds: res.completedPracticeIds });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update practice status.');
    } finally {
      setMarkingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Selector Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-line">
        <div className="space-y-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBackToRoadmap}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Roadmap</span>
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl">
            <select
              aria-label="Select syllabus"
              value={activeSyllabus?.id || ''}
              onChange={(e) => {
                const nextSyl = syllabi.find((s) => s.id === e.target.value);
                if (nextSyl?.topics[0]) {
                  onSelectTarget(nextSyl.id, nextSyl.topics[0].id);
                }
              }}
              className="px-3 py-2 text-sm bg-surface border border-line rounded-lg focus:border-cobalt focus:outline-none"
            >
              {syllabi.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.title}
                </option>
              ))}
            </select>
            <select
              aria-label="Select topic"
              value={activeTopic?.id || ''}
              onChange={(e) => {
                if (activeSyllabus) onSelectTarget(activeSyllabus.id, e.target.value);
              }}
              className="px-3 py-2 text-sm bg-surface border border-line rounded-lg focus:border-cobalt focus:outline-none"
            >
              {activeSyllabus?.topics.map((t) => (
                <option key={t.id} value={t.id}>
                  U{t.unitNumber}: {t.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeSyllabus && activeTopic && (
            <>
              <button
                type="button"
                disabled={loading}
                onClick={() => loadLesson(activeSyllabus.id, activeTopic.id, true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-ink-secondary bg-surface border border-line hover:border-line-strong rounded-lg transition-colors whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Regenerate</span>
              </button>
              <button
                type="button"
                onClick={() => onStartTopicQuiz(activeSyllabus.id, activeTopic.id)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-cobalt hover:bg-cobalt-hover rounded-lg transition-colors whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Quiz This Topic</span>
              </button>
            </>
          )}
        </div>
      </div>

      {loading && (
        <div className="bg-surface border border-line rounded-xl p-12 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-cobalt mx-auto mb-3" />
          <h2 className="font-display text-lg font-semibold text-ink">
            Generating curriculum-locked micro-lesson...
          </h2>
          <p className="text-sm text-ink-secondary mt-1">
            Preparing concise explanations, exam tips, and a 3-problem practice set tailored to your
            current level.
          </p>
        </div>
      )}

      {!loading && error && (
        <div className="bg-surface border border-line rounded-xl p-6">
          <p className="text-sm text-gap">{error}</p>
        </div>
      )}

      {!loading && lesson && (
        <article className="space-y-8">
          {/* Header Card */}
          <header className="bg-surface border border-line rounded-xl p-6 sm:p-8">
            <p className="text-xs font-mono text-ink-muted">
              {activeSyllabus?.code} · {lesson.unitLabel} · {lesson.readMinutes} min read
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink mt-2">
              {lesson.headline}
            </h1>
            <p className="text-base text-ink-secondary leading-relaxed mt-3 max-w-3xl">
              {lesson.coreIdea}
            </p>
          </header>

          {/* Concept Sections */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {lesson.sections.map((sec, idx) => (
              <section
                key={idx}
                className="bg-surface border border-line rounded-xl p-6 flex flex-col justify-between"
              >
                <div>
                  <p className="font-mono text-xs text-cobalt mb-2">
                    0{idx + 1}. Core concept
                  </p>
                  <h2 className="font-display text-base font-semibold text-ink">{sec.heading}</h2>
                  <p className="text-sm text-ink-secondary leading-relaxed mt-2.5">{sec.body}</p>
                </div>
                <p className="text-xs font-medium text-ink pt-4 mt-4 border-t border-line">
                  Takeaway: <span className="font-normal text-ink-secondary">{sec.keyTakeaway}</span>
                </p>
              </section>
            ))}
          </div>

          {/* Worked Example + Tips & Pitfalls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 bg-surface border border-line rounded-xl p-6">
              <p className="text-xs font-medium text-cobalt mb-1">Worked example</p>
              <h2 className="font-display text-lg font-semibold text-ink">
                {lesson.workedExample.title}
              </h2>
              <p className="text-sm text-ink-secondary mt-2 leading-relaxed">
                {lesson.workedExample.problem}
              </p>
              <ol className="mt-5 space-y-3 border-t border-line pt-4">
                {lesson.workedExample.walkthrough.map((step, i) => (
                  <li key={i} className="flex items-start gap-3 text-sm text-ink-secondary">
                    <span className="font-mono text-xs font-semibold text-cobalt mt-0.5 tabular-nums shrink-0">
                      {i + 1}.
                    </span>
                    <span className="leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>
              <p className="text-xs font-mono text-ink bg-surface-subtle rounded-lg px-3.5 py-2.5 mt-5">
                {lesson.workedExample.complexityOrResult}
              </p>
            </section>

            <div className="lg:col-span-5 space-y-5">
              <section className="bg-surface border border-line rounded-xl p-6">
                <h2 className="font-display text-base font-semibold text-ink mb-3">
                  Semester exam tips
                </h2>
                <ul className="space-y-2.5 text-sm text-ink-secondary">
                  {lesson.examTips.map((tip, i) => (
                    <li key={i} className="flex items-start gap-2.5 leading-relaxed">
                      <CheckCircle2 className="w-4 h-4 text-mastered mt-0.5 shrink-0" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="bg-surface border border-line rounded-xl p-6">
                <h2 className="font-display text-base font-semibold text-ink mb-3">
                  Common pitfalls to avoid
                </h2>
                <ul className="space-y-2.5 text-sm text-ink-secondary list-disc pl-4">
                  {lesson.commonPitfalls.map((pit, i) => (
                    <li key={i} className="leading-relaxed">
                      {pit}
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>

          {/* Curated Practice Set */}
          <section className="space-y-4">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-ink">
                  Curated practice set
                </h2>
                <p className="text-xs text-ink-secondary mt-1">
                  Completing each problem updates your topic mastery score and daily streak.
                </p>
              </div>
              <span className="font-mono text-xs text-ink-muted tabular-nums whitespace-nowrap">
                {lesson.completedPracticeIds.length}/{lesson.practiceProblems.length} solved
              </span>
            </div>

            <div className="space-y-4">
              {lesson.practiceProblems.map((prob, idx) => {
                const done = lesson.completedPracticeIds.includes(prob.id);
                const hintOpen = Boolean(openHints[prob.id]);
                const solOpen = Boolean(openSolutions[prob.id]);

                return (
                  <div key={prob.id} className="bg-surface border border-line rounded-xl p-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                        <span className="font-mono font-medium text-ink-secondary">
                          Problem {idx + 1}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{prob.kind}</span>
                        <span aria-hidden="true">·</span>
                        <span>{prob.difficulty}</span>
                        {prob.timeComplexity && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">Time {prob.timeComplexity}</span>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={done || markingId === prob.id}
                        onClick={() => handleMarkPracticed(prob.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto ${
                          done
                            ? 'bg-mastered-wash text-mastered cursor-default'
                            : 'border border-line text-ink hover:border-cobalt hover:text-cobalt'
                        }`}
                      >
                        {markingId === prob.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : done ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Practiced</span>
                          </>
                        ) : (
                          <span>Mark Practiced</span>
                        )}
                      </button>
                    </div>

                    <h3 className="font-display text-base font-semibold text-ink">{prob.title}</h3>
                    <p className="text-sm text-ink-secondary leading-relaxed mt-2">{prob.prompt}</p>

                    <div className="flex flex-wrap items-center gap-4 mt-4 pt-3 border-t border-line">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenHints((prev) => ({ ...prev, [prob.id]: !prev[prob.id] }))
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-cobalt hover:text-cobalt-hover"
                      >
                        {hintOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                        <span>{hintOpen ? 'Hide Hint' : 'Show Hint'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenSolutions((prev) => ({ ...prev, [prob.id]: !prev[prob.id] }))
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary hover:text-ink"
                      >
                        {solOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                        <span>{solOpen ? 'Hide Solution Outline' : 'Show Solution Outline'}</span>
                      </button>
                    </div>

                    {hintOpen && (
                      <p className="text-xs text-ink-secondary bg-cobalt-wash/70 rounded-lg px-3.5 py-2.5 mt-3 leading-relaxed">
                        <strong className="text-cobalt font-medium">Hint: </strong>
                        {prob.hint}
                      </p>
                    )}

                    {solOpen && (
                      <p className="text-xs text-ink-secondary bg-surface-subtle rounded-lg px-3.5 py-2.5 mt-2.5 leading-relaxed">
                        <strong className="text-ink font-medium">Solution outline: </strong>
                        {prob.solutionOutline}
                        {prob.spaceComplexity ? ` (Space: ${prob.spaceComplexity})` : ''}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </article>
      )}
    </div>
  );
}
