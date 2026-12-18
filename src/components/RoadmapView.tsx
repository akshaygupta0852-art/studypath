import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ArrowRight, BookOpen, Play, RefreshCw } from 'lucide-react';
import type { RoadmapResponse, RoadmapTopicNode, Syllabus, TopicStatus } from '../../shared/types';
import { api } from '../lib/api';
import { STATUS_META, StatusLabel } from './StatusLabel';

type FilterMode = 'all' | TopicStatus;

export function RoadmapView({
  syllabi,
  selectedSyllabusId,
  onSelectSyllabus,
  onStartQuiz,
  onOpenLesson,
}: {
  syllabi: Syllabus[];
  selectedSyllabusId: string;
  onSelectSyllabus: (id: string) => void;
  onStartQuiz: (syllabusId: string, topicIds?: string[]) => void;
  onOpenLesson: (syllabusId: string, topicId: string) => void;
}) {
  const [roadmap, setRoadmap] = useState<RoadmapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterMode>('all');
  const [activeTopicId, setActiveTopicId] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  async function loadRoadmap(id: string) {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getRoadmap(id);
      setRoadmap(data);
      const firstGap =
        data.nodes.find((n) => n.status === 'gap') ??
        data.nodes.find((n) => n.status === 'review') ??
        data.nodes[0];
      setActiveTopicId(firstGap?.id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load roadmap.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadRoadmap(selectedSyllabusId);
  }, [selectedSyllabusId]);

  useEffect(() => {
    if (!roadmap || !stageRef.current) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      gsap.from('.roadmap-unit-card', {
        y: 16,
        opacity: 0,
        duration: 0.45,
        stagger: 0.07,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });
      gsap.from('.roadmap-connector', {
        strokeDashoffset: 60,
        opacity: 0,
        duration: 0.55,
        stagger: 0.05,
        ease: 'power2.out',
        clearProps: 'opacity',
      });
    }, stageRef);
    return () => ctx.revert();
  }, [roadmap, filter]);

  const units = useMemo(() => {
    if (!roadmap) return [];
    const grouped = new Map<number, { unitNumber: number; unitTitle: string; nodes: RoadmapTopicNode[] }>();
    for (const node of roadmap.nodes) {
      if (filter !== 'all' && node.status !== filter) continue;
      const existing = grouped.get(node.unitNumber) ?? {
        unitNumber: node.unitNumber,
        unitTitle: node.unitTitle,
        nodes: [],
      };
      existing.nodes.push(node);
      grouped.set(node.unitNumber, existing);
    }
    return Array.from(grouped.values()).sort((a, b) => a.unitNumber - b.unitNumber);
  }, [roadmap, filter]);

  const selectedNode = useMemo(
    () => roadmap?.nodes.find((n) => n.id === activeTopicId) ?? null,
    [roadmap, activeTopicId],
  );

  const filterTabs: Array<{ id: FilterMode; label: string; count: number }> = roadmap
    ? [
        { id: 'all', label: 'All Topics', count: roadmap.stats.totalTopics },
        { id: 'gap', label: 'Weak Gaps', count: roadmap.stats.gapCount },
        { id: 'review', label: 'Needs Review', count: roadmap.stats.reviewCount },
        { id: 'mastered', label: 'Mastered', count: roadmap.stats.masteredCount },
        { id: 'untested', label: 'Not Tested', count: roadmap.stats.untestedCount },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-line">
        <div className="min-w-0">
          <label htmlFor="roadmap-syllabus-select" className="block text-xs text-ink-muted mb-1">
            Active syllabus
          </label>
          <select
            id="roadmap-syllabus-select"
            value={selectedSyllabusId}
            onChange={(e) => onSelectSyllabus(e.target.value)}
            className="text-base font-display font-semibold text-ink bg-surface border border-line rounded-lg px-3 py-2 focus:border-cobalt focus:outline-none max-w-full"
          >
            {syllabi.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.title} (Sem {s.semester})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadRoadmap(selectedSyllabusId)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-ink-secondary bg-surface border border-line hover:border-line-strong rounded-lg transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => onStartQuiz(selectedSyllabusId)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-cobalt hover:bg-cobalt-hover rounded-lg transition-colors whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Run Adaptive Diagnostic</span>
          </button>
        </div>
      </div>

      {loading && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
          <div className="lg:col-span-8 h-96 bg-surface border border-line rounded-xl" />
          <div className="lg:col-span-4 h-96 bg-surface border border-line rounded-xl" />
        </div>
      )}

      {!loading && error && (
        <div className="bg-surface border border-line rounded-xl p-6 text-sm text-gap">{error}</div>
      )}

      {!loading && roadmap && (
        <>
          {/* Summary Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-surface border border-line rounded-xl px-4 py-3.5">
              <p className="text-xs text-ink-muted">Overall Mastery</p>
              <p className="font-mono text-xl font-semibold text-ink tabular-nums mt-0.5">
                {roadmap.stats.overallMastery}%
              </p>
            </div>
            <div className="bg-surface border border-line rounded-xl px-4 py-3.5">
              <p className="text-xs text-ink-muted">Exam Readiness</p>
              <p className="font-mono text-xl font-semibold text-cobalt tabular-nums mt-0.5">
                {roadmap.stats.examReadiness}%
              </p>
            </div>
            <div className="bg-surface border border-line rounded-xl px-4 py-3.5">
              <p className="text-xs text-ink-muted">DSA Readiness</p>
              <p className="font-mono text-xl font-semibold text-mastered tabular-nums mt-0.5">
                {roadmap.stats.dsaReadiness}%
              </p>
            </div>
            <div className="bg-surface border border-line rounded-xl px-4 py-3.5">
              <p className="text-xs text-ink-muted">Weak Gaps</p>
              <p className="font-mono text-xl font-semibold text-gap tabular-nums mt-0.5">
                {roadmap.stats.gapCount}
              </p>
            </div>
          </div>

          {/* Interactive Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-surface-subtle rounded-lg w-fit">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                  filter === tab.id
                    ? 'bg-surface text-ink shadow-xs'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>

          {/* Two-Zone Roadmap Stage + Inspector */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div ref={stageRef} className="lg:col-span-8 space-y-0">
              {units.length === 0 ? (
                <div className="bg-surface border border-line rounded-xl p-10 text-center text-sm text-ink-secondary">
                  No topics match this status filter yet. Run a diagnostic quiz to evaluate topics.
                </div>
              ) : (
                units.map((unit, unitIdx) => (
                  <div key={unit.unitNumber}>
                    <div className="roadmap-unit-card bg-surface border border-line rounded-xl p-5">
                      <div className="flex items-baseline justify-between gap-3 mb-4 pb-3 border-b border-line">
                        <div>
                          <p className="font-mono text-xs text-ink-muted">
                            Unit {unit.unitNumber}
                          </p>
                          <h2 className="font-display text-base font-semibold text-ink">
                            {unit.unitTitle}
                          </h2>
                        </div>
                        <span className="text-xs text-ink-muted tabular-nums whitespace-nowrap">
                          {unit.nodes.length} topic{unit.nodes.length === 1 ? '' : 's'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {unit.nodes.map((node) => {
                          const meta = STATUS_META[node.status];
                          const isSelected = activeTopicId === node.id;
                          return (
                            <button
                              key={node.id}
                              type="button"
                              onClick={() => setActiveTopicId(node.id)}
                              className={`text-left rounded-lg border p-4 transition-all ${
                                isSelected
                                  ? 'border-cobalt ring-1 ring-cobalt/20 bg-cobalt-wash/40'
                                  : `${meta.borderClass} ${meta.surfaceClass}/50 hover:border-cobalt/50`
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 mb-1.5">
                                <StatusLabel status={node.status} score={node.score} compact />
                                <span className="text-[11px] font-mono text-ink-muted tabular-nums">
                                  {node.estimatedMinutes}m
                                </span>
                              </div>
                              <p className="text-sm font-semibold text-ink leading-snug">
                                {node.title}
                              </p>
                              <p className="text-xs text-ink-muted mt-2">
                                {node.examWeight} exam weight ·{' '}
                                {node.track === 'both'
                                  ? 'Exam & DSA'
                                  : node.track === 'dsa'
                                    ? 'DSA focus'
                                    : 'Exam focus'}
                              </p>
                              {/* Thin progress track */}
                              <div className="h-1.5 bg-slate-200/80 rounded-full overflow-hidden mt-3">
                                <div
                                  className="h-full rounded-full transition-all duration-500"
                                  style={{
                                    width: `${node.status === 'untested' ? 0 : Math.max(8, node.score)}%`,
                                    backgroundColor: meta.strokeHex,
                                  }}
                                />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Animated SVG Dependency Connector between Units */}
                    {unitIdx < units.length - 1 && (
                      <div className="flex justify-center py-1" aria-hidden="true">
                        <svg width="24" height="32" viewBox="0 0 24 32">
                          <path
                            className="roadmap-connector"
                            d="M12 0 L12 28"
                            stroke="#94A3B8"
                            strokeWidth="2"
                            strokeDasharray="60"
                            strokeDashoffset="0"
                            fill="none"
                          />
                          <path
                            d="M7 23 L12 29 L17 23"
                            stroke="#94A3B8"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            fill="none"
                          />
                        </svg>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Topic Inspector Deck */}
            <aside className="lg:col-span-4 bg-surface border border-line rounded-xl p-6 lg:sticky lg:top-24">
              {selectedNode ? (
                <div className="space-y-5">
                  <div>
                    <p className="font-mono text-xs text-ink-muted">
                      Unit {selectedNode.unitNumber} · {selectedNode.unitTitle}
                    </p>
                    <h3 className="font-display text-lg font-semibold text-ink mt-1">
                      {selectedNode.title}
                    </h3>
                    <div className="mt-2">
                      <StatusLabel status={selectedNode.status} score={selectedNode.score} />
                    </div>
                  </div>

                  <p className="text-sm text-ink-secondary leading-relaxed">
                    {selectedNode.summary}
                  </p>

                  <div className="pt-4 border-t border-line space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-ink-muted">Exam weight</span>
                      <span className="font-medium text-ink">{selectedNode.examWeight}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ink-muted">Prep track</span>
                      <span className="font-medium text-ink">
                        {selectedNode.track === 'both'
                          ? 'Semester Exam & DSA'
                          : selectedNode.track === 'dsa'
                            ? 'Coding / DSA Interview'
                            : 'University Exam'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ink-muted">Estimated study time</span>
                      <span className="font-mono text-ink tabular-nums">
                        {selectedNode.estimatedMinutes} min
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ink-muted">Practice completed</span>
                      <span className="font-mono text-ink tabular-nums">
                        {selectedNode.completedPracticeCount} solved
                      </span>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-line">
                    <p className="text-xs font-medium text-ink mb-2">Key syllabus concepts</p>
                    <p className="text-xs text-ink-secondary leading-relaxed">
                      {selectedNode.keyConcepts.join(' · ')}
                    </p>
                  </div>

                  {!selectedNode.prerequisitesMet && selectedNode.prerequisites.length > 0 && (
                    <p className="text-xs text-review bg-review-wash border border-amber-200 rounded-lg px-3 py-2">
                      Tip: Strengthening earlier prerequisite topics first usually raises accuracy on
                      this unit.
                    </p>
                  )}

                  <div className="space-y-2 pt-2">
                    <button
                      type="button"
                      onClick={() => onOpenLesson(roadmap.syllabus.id, selectedNode.id)}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-cobalt hover:bg-cobalt-hover rounded-lg transition-colors"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>Open Micro-Lesson &amp; Practice</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartQuiz(roadmap.syllabus.id, [selectedNode.id])}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-ink bg-surface border border-line hover:border-line-strong rounded-lg transition-colors"
                    >
                      <span>Take Focused Topic Quiz</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-ink-secondary">
                  Select a topic node on the roadmap to inspect key concepts and launch a lesson.
                </p>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
