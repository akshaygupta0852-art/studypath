import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, BookOpen, CheckCircle2, Compass, Layers, Users } from 'lucide-react';
import type { Syllabus, UserRole } from '../../shared/types';
import { api } from '../lib/api';
import { ImageWithFallback } from './ImageWithFallback';

gsap.registerPlugin(ScrollTrigger);

export function LandingView({
  onOpenAuth,
  onSelectPreviewSyllabus,
}: {
  onOpenAuth: (mode: 'login' | 'register', role?: UserRole) => void;
  onSelectPreviewSyllabus: (syllabusId: string) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [catalog, setCatalog] = useState<Syllabus[]>([]);

  useEffect(() => {
    let active = true;
    api
      .getCatalog()
      .then((res) => {
        if (active) setCatalog(res.syllabi);
      })
      .catch(() => {
        // Keep page clean if catalog request fails temporarily.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !rootRef.current) return;

    const ctx = gsap.context(() => {
      gsap.from('.hero-stagger', {
        y: 18,
        opacity: 0,
        duration: 0.65,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });

      gsap.utils.toArray<HTMLElement>('.reveal-section').forEach((el) => {
        gsap.from(el, {
          y: 20,
          opacity: 0,
          duration: 0.6,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: el,
            start: 'top 86%',
            once: true,
          },
        });
      });
    }, rootRef);

    return () => ctx.revert();
  }, []);

  return (
    <div ref={rootRef} className="min-h-screen bg-canvas text-ink">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-sm border-b border-line">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-ink whitespace-nowrap shrink-0"
          >
            CourseGraph
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-ink-secondary">
            <a
              href="#workflow"
              className="hover:text-ink transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#catalog"
              className="hover:text-ink transition-colors whitespace-nowrap shrink-0"
            >
              RGPV Syllabi
            </a>
            <a
              href="#students"
              className="hover:text-ink transition-colors whitespace-nowrap shrink-0"
            >
              For Students
            </a>
            <a
              href="#faculty"
              className="hover:text-ink transition-colors whitespace-nowrap shrink-0"
            >
              For Faculty
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('register', 'student')}
              className="px-4 py-2 text-xs font-medium text-white bg-cobalt hover:bg-cobalt-hover rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Get Started
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-10 lg:pt-16 lg:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="hero-stagger text-xs font-medium text-cobalt mb-3">
                Built for RGPV &amp; regional engineering curricula
              </p>
              <h1 className="hero-stagger font-display text-[clamp(2.1rem,3.6vw,3.35rem)] font-bold tracking-tight leading-[1.08] text-ink max-w-xl">
                Turn your semester syllabus into a mastery roadmap.
              </h1>
              <p className="hero-stagger text-base text-ink-secondary leading-relaxed mt-5 max-w-lg">
                Select or upload your exact course syllabus, take a quick adaptive diagnostic, and
                follow curriculum-locked micro-lessons that prepare you for both semester exams and
                coding interviews.
              </p>

              <div className="hero-stagger flex flex-wrap items-center gap-3 mt-8">
                <button
                  type="button"
                  onClick={() => onOpenAuth('register', 'student')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-cobalt hover:bg-cobalt-hover rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Start Student Workspace</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login', 'student')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-ink bg-surface border border-line hover:border-line-strong rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Sign In
                </button>
              </div>

              <div className="hero-stagger flex items-center gap-3 text-xs text-ink-muted mt-6">
                <span>Curriculum-locked quizzes</span>
                <span aria-hidden="true">·</span>
                <span>Dual exam &amp; DSA tracking</span>
                <span aria-hidden="true">·</span>
                <span>Cohort gap analytics</span>
              </div>
            </div>

            <div className="lg:col-span-6 hero-stagger">
              <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-line bg-surface">
                <ImageWithFallback
                  src="/src/assets/images/hero_syllabus_roadmap_1797626422042.jpg"
                  alt="Engineering desk with printed syllabus and connected knowledge graph"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* 4-column summary strip directly below hero */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mt-10 pt-8 border-t border-line">
            <div>
              <p className="font-mono text-2xl font-semibold text-ink tabular-nums">4 Cores</p>
              <p className="text-xs text-ink-secondary mt-1">
                Preloaded RGPV CSE syllabi ready for Semesters 3 to 5
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-ink tabular-nums">PDF / Text</p>
              <p className="text-xs text-ink-secondary mt-1">
                Upload any branch syllabus to extract structured unit maps
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-ink tabular-nums">2 Tracks</p>
              <p className="text-xs text-ink-secondary mt-1">
                Separate readiness scores for semester exams and DSA interviews
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-ink tabular-nums">1 View</p>
              <p className="text-xs text-ink-secondary mt-1">
                Shared cohort gap matrix so faculty spot bottlenecks early
              </p>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="workflow" className="border-t border-line bg-surface">
          <div className="max-w-7xl mx-auto px-6 py-16 reveal-section">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
                01. One structured loop from syllabus to readiness
              </h2>
              <p className="text-sm sm:text-base text-ink-secondary mt-3 leading-relaxed">
                Instead of bouncing between disjointed playlists and generic chat threads, every
                quiz question, explanation, and practice problem stays anchored to your unit map.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mt-12">
              <div className="pt-5 border-t border-line">
                <Compass className="w-5 h-5 text-cobalt mb-4" aria-hidden="true" />
                <h3 className="font-display text-lg font-semibold text-ink">
                  Diagnose the exact gap
                </h3>
                <p className="text-sm text-ink-secondary leading-relaxed mt-2">
                  Take a short adaptive check across your unit topics. Weak concepts surface in
                  crimson, developing topics in amber, and mastered nodes in emerald.
                </p>
              </div>
              <div className="pt-5 border-t border-line">
                <BookOpen className="w-5 h-5 text-cobalt mb-4" aria-hidden="true" />
                <h3 className="font-display text-lg font-semibold text-ink">
                  Study curriculum-locked lessons
                </h3>
                <p className="text-sm text-ink-secondary leading-relaxed mt-2">
                  Generate focused micro-lessons anchored strictly to the selected unit—complete
                  with worked walkthroughs, exam tips, pitfalls, and coding problems.
                </p>
              </div>
              <div className="pt-5 border-t border-line">
                <Layers className="w-5 h-5 text-cobalt mb-4" aria-hidden="true" />
                <h3 className="font-display text-lg font-semibold text-ink">
                  Build streaks that translate
                </h3>
                <p className="text-sm text-ink-secondary leading-relaxed mt-2">
                  Track daily consistency alongside dual readiness indices so semester revision and
                  technical interview preparation move forward together.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Preloaded RGPV Syllabi */}
        <section id="catalog" className="border-t border-line bg-canvas">
          <div className="max-w-7xl mx-auto px-6 py-16 reveal-section">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
                  02. Ready-to-run RGPV CSE syllabi
                </h2>
                <p className="text-sm text-ink-secondary mt-2 max-w-xl">
                  Start immediately with structured semester templates, or upload your own university
                  syllabus PDF or text inside the workspace.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenAuth('register', 'student')}
                className="text-sm font-medium text-cobalt hover:text-cobalt-hover transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                Upload a custom syllabus →
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-10">
              {catalog.map((syl) => (
                <button
                  key={syl.id}
                  type="button"
                  onClick={() => onSelectPreviewSyllabus(syl.id)}
                  className="text-left bg-surface border border-line hover:border-cobalt/60 rounded-xl p-6 transition-colors group"
                >
                  <div className="flex items-center justify-between gap-3 text-xs text-ink-muted">
                    <span className="font-mono font-medium text-ink-secondary">
                      {syl.code} · Semester {syl.semester}
                    </span>
                    <span className="tabular-nums">{syl.topics.length} topics</span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-ink mt-2 group-hover:text-cobalt transition-colors">
                    {syl.title}
                  </h3>
                  <p className="text-sm text-ink-secondary mt-2 leading-relaxed">
                    {syl.description}
                  </p>
                  <div className="flex items-center gap-2 text-xs text-ink-muted mt-4 pt-4 border-t border-line">
                    <span>{syl.university}</span>
                    <span aria-hidden="true">·</span>
                    <span>Units 1–{Math.max(...syl.topics.map((t) => t.unitNumber))}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-cobalt font-medium">Open roadmap</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* For Students Showcase */}
        <section id="students" className="border-t border-line bg-surface">
          <div className="max-w-7xl mx-auto px-6 py-16 reveal-section">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-6">
                <div className="h-full min-h-[260px] rounded-xl overflow-hidden border border-line bg-surface-subtle">
                  <ImageWithFallback
                    src="/src/assets/images/student_study_workspace_1797626422657.jpg"
                    alt="Engineering student studying data structures with notebook and laptop"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
              <div className="lg:col-span-6 flex flex-col justify-center">
                <p className="text-xs font-medium text-cobalt mb-2">Student workspace</p>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
                  Bridge university theory and coding interviews without doubling the workload.
                </h2>
                <p className="text-sm sm:text-base text-ink-secondary leading-relaxed mt-4">
                  Every roadmap topic maps directly to its semester exam weightage and interview
                  relevance. Focus study sessions on high-weight gaps first instead of rereading
                  chapters you already know.
                </p>
                <ul className="mt-6 space-y-3 text-sm text-ink-secondary">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-mastered mt-0.5 shrink-0" />
                    <span>Prerequisite-aware roadmap links Unit 1 foundations to advanced DP and graphs.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-mastered mt-0.5 shrink-0" />
                    <span>Each generated practice set pairs a university question, DSA problem, and viva prompt.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-mastered mt-0.5 shrink-0" />
                    <span>28-day activity grid tracks consistent exam and coding momentum.</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* For Faculty Showcase */}
        <section id="faculty" className="border-t border-line bg-canvas">
          <div className="max-w-7xl mx-auto px-6 py-16 reveal-section">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center order-2 lg:order-1">
                <p className="text-xs font-medium text-cobalt mb-2">Faculty cohort analytics</p>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
                  Spot class-wide learning gaps before mid-semester exams arrive.
                </h2>
                <p className="text-sm sm:text-base text-ink-secondary leading-relaxed mt-4">
                  Create a course cohort, share its short join code with your section, and monitor
                  aggregated mastery across every syllabus unit—without manual spreadsheet tracking.
                </p>
                <div className="mt-7 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register', 'teacher')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-ink hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Users className="w-4 h-4" />
                    <span>Create Faculty Account</span>
                  </button>
                </div>
              </div>
              <div className="lg:col-span-6 order-1 lg:order-2">
                <div className="h-full min-h-[260px] rounded-xl overflow-hidden border border-line bg-surface-subtle">
                  <ImageWithFallback
                    src="/src/assets/images/faculty_cohort_review_1797626422140.jpg"
                    alt="University professor reviewing curriculum diagram with engineering students"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-ink-muted">
          <div className="flex items-center gap-3">
            <span className="font-display font-semibold text-ink">CourseGraph</span>
            <span aria-hidden="true">·</span>
            <span>Curriculum-locked learning roadmaps</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => onOpenAuth('login', 'student')}
              className="hover:text-ink transition-colors"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register', 'student')}
              className="hover:text-ink transition-colors"
            >
              Student Signup
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register', 'teacher')}
              className="hover:text-ink transition-colors"
            >
              Faculty Signup
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
