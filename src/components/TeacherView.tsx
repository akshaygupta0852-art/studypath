import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Loader2, Plus, Users } from 'lucide-react';
import type { Syllabus, TeacherOverview } from '../../shared/types';
import { api } from '../lib/api';

export function TeacherView({ syllabi }: { syllabi: Syllabus[] }) {
  const [data, setData] = useState<TeacherOverview | null>(null);
  const [selectedCohortId, setSelectedCohortId] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newSyllabusId, setNewSyllabusId] = useState(syllabi[0]?.id || 'rgpv-cs-402');
  const [creating, setCreating] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  async function loadOverview(cohortId?: string) {
    setLoading(true);
    setError(null);
    try {
      const overview = await api.getTeacherOverview(cohortId);
      setData(overview);
      if (overview.selectedCohortId) {
        setSelectedCohortId(overview.selectedCohortId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load faculty analytics.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOverview(selectedCohortId);
  }, []);

  async function handleCreateCohort(e: FormEvent) {
    e.preventDefault();
    if (!newName.trim() || !newSyllabusId) return;
    setCreating(true);
    setError(null);
    try {
      const res = await api.createCohort({
        name: newName.trim(),
        syllabusId: newSyllabusId,
      });
      setNewName('');
      await loadOverview(res.cohort.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create cohort.');
    } finally {
      setCreating(false);
    }
  }

  function handleCopyCode(code: string) {
    void navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1800);
  }

  const activeCohort = data?.cohorts.find((c) => c.id === data.selectedCohortId) ?? null;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-line">
        <div>
          <p className="text-xs text-ink-muted">Faculty analytics workspace</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink mt-1">
            Cohort Mastery &amp; Gap Matrix
          </h1>
        </div>
      </div>

      {/* Create Cohort Strip */}
      <section className="bg-surface border border-line rounded-xl p-6">
        <h2 className="font-display text-base font-semibold text-ink mb-1">
          Create a new class section
        </h2>
        <p className="text-xs text-ink-secondary">
          Each section gets a unique join code students enter on their dashboard to share topic
          progress with you.
        </p>
        <form onSubmit={handleCreateCohort} className="grid grid-cols-1 sm:grid-cols-12 gap-3 mt-4">
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="e.g. CS-402 Section B (Spring)"
            className="sm:col-span-5 px-3 py-2 text-sm bg-surface border border-line rounded-lg focus:border-cobalt focus:outline-none"
          />
          <select
            value={newSyllabusId}
            onChange={(e) => setNewSyllabusId(e.target.value)}
            className="sm:col-span-5 px-3 py-2 text-sm bg-surface border border-line rounded-lg focus:border-cobalt focus:outline-none"
          >
            {syllabi.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.title}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={creating}
            className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-cobalt hover:bg-cobalt-hover disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>Create</span>
          </button>
        </form>
      </section>

      {error && (
        <p className="text-xs text-gap bg-gap-wash border border-red-200 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {loading && (
        <div className="h-64 bg-surface border border-line rounded-xl animate-pulse" />
      )}

      {!loading && data && (
        <>
          {/* Cohort Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.cohorts.map((coh) => {
              const selected = coh.id === data.selectedCohortId;
              return (
                <div
                  key={coh.id}
                  onClick={() => loadOverview(coh.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') loadOverview(coh.id);
                  }}
                  className={`text-left bg-surface border rounded-xl p-5 cursor-pointer transition-colors ${
                    selected ? 'border-cobalt ring-1 ring-cobalt/20' : 'border-line hover:border-line-strong'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-ink-secondary">{coh.syllabusCode}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCopyCode(coh.code);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-mono text-cobalt hover:text-cobalt-hover"
                      title="Copy student join code"
                    >
                      <span>{coh.code}</span>
                      {copiedCode === coh.code ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                  <h3 className="font-display text-base font-semibold text-ink mt-1.5">
                    {coh.name}
                  </h3>
                  <div className="flex items-center gap-4 text-xs text-ink-secondary mt-4 pt-3 border-t border-line tabular-nums">
                    <span>{coh.studentCount} students</span>
                    <span aria-hidden="true">·</span>
                    <span>Avg {coh.averageMastery}%</span>
                    <span aria-hidden="true">·</span>
                    <span className={coh.weakTopicCount > 0 ? 'text-gap' : 'text-ink-muted'}>
                      {coh.weakTopicCount} gap topics
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {activeCohort && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Topic-Level Gap Matrix */}
              <section className="lg:col-span-7 bg-surface border border-line rounded-xl p-6">
                <h2 className="font-display text-lg font-semibold text-ink">
                  Topic gap breakdown — {activeCohort.name}
                </h2>
                <p className="text-xs text-ink-secondary mt-1">
                  Aggregated mastery distribution across students enrolled via{' '}
                  <span className="font-mono text-ink">{activeCohort.code}</span>.
                </p>

                <div className="mt-5 divide-y divide-line border-t border-line">
                  {data.topicGapMatrix.map((row) => {
                    const total =
                      row.gapStudents +
                      row.reviewStudents +
                      row.masteredStudents +
                      row.untestedStudents;
                    const pct = (n: number) => (total > 0 ? `${(n / total) * 100}%` : '0%');
                    return (
                      <div key={row.topicId} className="py-3.5">
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="text-sm font-medium text-ink">
                            <span className="font-mono text-xs text-ink-muted mr-2">
                              U{row.unitNumber}
                            </span>
                            {row.topicTitle}
                          </p>
                          <span className="font-mono text-xs text-ink-secondary tabular-nums whitespace-nowrap">
                            Avg {row.averageScore}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden flex mt-2">
                          <div className="bg-mastered" style={{ width: pct(row.masteredStudents) }} />
                          <div className="bg-amber-500" style={{ width: pct(row.reviewStudents) }} />
                          <div className="bg-gap" style={{ width: pct(row.gapStudents) }} />
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-muted mt-1.5 tabular-nums">
                          <span>{row.masteredStudents} mastered</span>
                          <span>{row.reviewStudents} review</span>
                          <span className={row.gapStudents > 0 ? 'text-gap font-medium' : ''}>
                            {row.gapStudents} weak gap
                          </span>
                          <span>{row.untestedStudents} untested</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Student Readiness Table */}
              <section className="lg:col-span-5 bg-surface border border-line rounded-xl p-6">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h2 className="font-display text-lg font-semibold text-ink">Enrolled students</h2>
                  <span className="text-xs font-mono text-ink-muted tabular-nums">
                    {data.students.length} total
                  </span>
                </div>

                {data.students.length === 0 ? (
                  <div className="py-10 text-center border-t border-line">
                    <Users className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm text-ink-secondary">No students have joined yet.</p>
                    <p className="text-xs text-ink-muted mt-1">
                      Share join code{' '}
                      <span className="font-mono font-semibold text-cobalt">
                        {activeCohort.code}
                      </span>{' '}
                      so students appear here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-left text-ink-muted border-b border-line">
                          <th className="py-2 pr-3 font-medium">Student</th>
                          <th className="py-2 px-2 font-medium text-right">Exam</th>
                          <th className="py-2 px-2 font-medium text-right">DSA</th>
                          <th className="py-2 pl-2 font-medium text-right">Gaps</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {data.students.map((st) => (
                          <tr key={st.id}>
                            <td className="py-2.5 pr-3">
                              <p className="font-medium text-ink">{st.name}</p>
                              <p className="text-[11px] text-ink-muted">{st.email}</p>
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums text-ink">
                              {st.examReadiness}%
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums text-ink">
                              {st.dsaReadiness}%
                            </td>
                            <td
                              className={`py-2.5 pl-2 text-right font-mono tabular-nums font-medium ${
                                st.weakGaps > 0 ? 'text-gap' : 'text-mastered'
                              }`}
                            >
                              {st.weakGaps}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
