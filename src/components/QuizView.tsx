import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Loader2,
  XCircle,
} from 'lucide-react';
import type { QuizSession, QuizSubmissionResult } from '../../shared/types';
import { api } from '../lib/api';
import { StatusLabel } from './StatusLabel';

export function QuizView({
  syllabusId,
  topicIds,
  onExitToRoadmap,
  onOpenLesson,
}: {
  syllabusId: string;
  topicIds?: string[];
  onExitToRoadmap: () => void;
  onOpenLesson: (syllabusId: string, topicId: string) => void;
}) {
  const [session, setSession] = useState<QuizSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<QuizSubmissionResult | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setResult(null);
    setAnswers({});
    setCurrentIdx(0);

    api
      .generateQuiz({
        syllabusId,
        topicIds: topicIds && topicIds.length > 0 ? topicIds : undefined,
        questionCount: topicIds && topicIds.length === 1 ? 4 : 6,
        mode: topicIds && topicIds.length > 0 ? 'focused' : 'adaptive',
      })
      .then((quiz) => {
        if (active) setSession(quiz);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to generate quiz.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [syllabusId, topicIds]);

  useEffect(() => {
    if (!cardRef.current || !session || result) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;
    gsap.fromTo(
      cardRef.current,
      { y: 12, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.3, ease: 'power2.out', clearProps: 'transform,opacity' },
    );
  }, [currentIdx, session, result]);

  async function handleSubmit() {
    if (!session) return;
    setSubmitting(true);
    setError(null);
    try {
      const graded = await api.submitQuiz({
        sessionId: session.id,
        answers,
      });
      setResult(graded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit diagnostic.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto bg-surface border border-line rounded-xl p-10 text-center">
        <Loader2 className="w-6 h-6 animate-spin text-cobalt mx-auto mb-3" />
        <h2 className="font-display text-lg font-semibold text-ink">
          Generating curriculum-locked diagnostic...
        </h2>
        <p className="text-sm text-ink-secondary mt-1">
          Tailoring questions to your syllabus units and current knowledge gaps.
        </p>
      </div>
    );
  }

  if (error && !session) {
    return (
      <div className="max-w-xl mx-auto bg-surface border border-line rounded-xl p-8">
        <p className="text-sm text-gap">{error}</p>
        <button
          type="button"
          onClick={onExitToRoadmap}
          className="mt-4 px-4 py-2 text-xs font-medium text-white bg-ink rounded-lg hover:bg-slate-800"
        >
          Back to Roadmap
        </button>
      </div>
    );
  }

  if (result) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="bg-surface border border-line rounded-xl p-6 sm:p-8">
          <p className="text-xs font-medium text-cobalt">Diagnostic complete</p>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mt-2 pb-6 border-b border-line">
            <div>
              <h1 className="font-display text-3xl font-bold text-ink tabular-nums">
                {result.scorePercent}% accuracy
              </h1>
              <p className="text-sm text-ink-secondary mt-1 tabular-nums">
                {result.correctCount} of {result.totalQuestions} correct · Streak:{' '}
                {result.streakDays} day{result.streakDays === 1 ? '' : 's'}
              </p>
            </div>
            <button
              type="button"
              onClick={onExitToRoadmap}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-cobalt hover:bg-cobalt-hover rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <span>View Updated Roadmap</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-5">
            <h2 className="text-xs font-medium text-ink-muted mb-3">Updated topic mastery</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {result.updatedTopics.map((ut) => {
                const matchingQ = result.feedback.find((f) => f.topicId === ut.topicId);
                return (
                  <div
                    key={ut.topicId}
                    className="flex items-center justify-between gap-3 p-3.5 border border-line rounded-lg"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink truncate">
                        {matchingQ?.topicTitle || ut.topicId}
                      </p>
                      <StatusLabel status={ut.status} score={ut.score} compact />
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenLesson(result.syllabusId, ut.topicId)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-cobalt hover:underline shrink-0"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      Lesson
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="font-display text-lg font-semibold text-ink">Question walkthrough</h2>
          {result.feedback.map((item, idx) => (
            <div key={item.questionId} className="bg-surface border border-line rounded-xl p-5">
              <div className="flex items-center gap-2 text-xs mb-2">
                {item.isCorrect ? (
                  <span className="inline-flex items-center gap-1 text-mastered font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Correct
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-gap font-medium">
                    <XCircle className="w-3.5 h-3.5" /> Needs review
                  </span>
                )}
                <span aria-hidden="true" className="text-ink-muted">
                  ·
                </span>
                <span className="text-ink-muted tabular-nums">
                  Q{idx + 1} · {item.topicTitle}
                </span>
              </div>
              <p className="text-sm font-medium text-ink">{item.prompt}</p>
              <div className="mt-3 text-xs space-y-1 text-ink-secondary">
                <p>
                  Your answer:{' '}
                  <span className={item.isCorrect ? 'text-mastered font-medium' : 'text-gap font-medium'}>
                    {item.selectedIndex >= 0 ? item.options[item.selectedIndex] : 'Skipped'}
                  </span>
                </p>
                {!item.isCorrect && (
                  <p>
                    Correct answer:{' '}
                    <span className="text-mastered font-medium">
                      {item.options[item.correctIndex]}
                    </span>
                  </p>
                )}
              </div>
              <p className="text-xs text-ink-secondary bg-surface-subtle rounded-lg px-3.5 py-2.5 mt-3 leading-relaxed">
                {item.explanation}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!session) return null;

  const q = session.questions[currentIdx];
  const answeredCount = Object.keys(answers).length;
  const total = session.questions.length;
  const allAnswered = answeredCount === total;
  const progressPct = ((currentIdx + 1) / total) * 100;

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onExitToRoadmap}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Roadmap</span>
        </button>
        <p className="text-xs font-mono text-ink-muted tabular-nums">
          Question {currentIdx + 1} of {total} · {answeredCount}/{total} answered
        </p>
      </div>

      <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
        <div
          className="h-full bg-cobalt rounded-full transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div ref={cardRef} className="bg-surface border border-line rounded-xl p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted mb-3">
          <span className="font-medium text-cobalt">{q.topicTitle}</span>
          <span aria-hidden="true">·</span>
          <span>{q.difficulty}</span>
          <span aria-hidden="true">·</span>
          <span>
            {q.track === 'both' ? 'Exam & DSA' : q.track === 'dsa' ? 'DSA Interview' : 'Exam Focus'}
          </span>
        </div>

        <h2 className="font-display text-lg sm:text-xl font-semibold text-ink leading-snug">
          {q.prompt}
        </h2>

        {q.codeSnippet && (
          <pre className="mt-4 p-4 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto leading-relaxed">
            <code>{q.codeSnippet}</code>
          </pre>
        )}

        <div className="mt-6 space-y-2.5">
          {q.options.map((opt, idx) => {
            const selected = answers[q.id] === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: idx }))}
                className={`w-full text-left flex items-start gap-3 px-4 py-3.5 rounded-lg border text-sm transition-colors ${
                  selected
                    ? 'border-cobalt bg-cobalt-wash text-ink font-medium'
                    : 'border-line bg-surface hover:border-line-strong text-ink-secondary'
                }`}
              >
                <span
                  className={`font-mono text-xs mt-0.5 shrink-0 ${
                    selected ? 'text-cobalt font-semibold' : 'text-ink-muted'
                  }`}
                >
                  {String.fromCharCode(65 + idx)}.
                </span>
                <span className="leading-snug">{opt}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <p className="text-xs text-gap bg-gap-wash border border-red-200 rounded-lg px-3 py-2 mt-4">
            {error}
          </p>
        )}

        <div className="flex items-center justify-between gap-3 pt-6 mt-6 border-t border-line">
          <button
            type="button"
            disabled={currentIdx === 0}
            onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-ink-secondary border border-line rounded-lg hover:border-line-strong disabled:opacity-40 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Previous
          </button>

          {currentIdx < total - 1 ? (
            <button
              type="button"
              onClick={() => setCurrentIdx((i) => Math.min(total - 1, i + 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-ink hover:bg-slate-800 rounded-lg transition-colors"
            >
              <span>Next Question</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting || !allAnswered}
              onClick={handleSubmit}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-cobalt hover:bg-cobalt-hover disabled:opacity-50 rounded-lg transition-colors"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Grading...</span>
                </>
              ) : (
                <span>Submit Diagnostic</span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Quick question jumper */}
      <div className="flex items-center justify-center gap-2">
        {session.questions.map((item, idx) => {
          const isAnswered = answers[item.id] !== undefined;
          const isCurrent = idx === currentIdx;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setCurrentIdx(idx)}
              className={`w-8 h-8 rounded-md text-xs font-mono tabular-nums border transition-colors ${
                isCurrent
                  ? 'border-cobalt bg-cobalt text-white font-semibold'
                  : isAnswered
                    ? 'border-emerald-200 bg-mastered-wash text-mastered'
                    : 'border-line bg-surface text-ink-secondary hover:border-line-strong'
              }`}
              aria-label={`Go to question ${idx + 1}`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}
