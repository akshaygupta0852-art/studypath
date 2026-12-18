import { useState, type FormEvent } from 'react';
import { X, ArrowRight, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../../shared/types';

export function AuthPanel({
  initialMode = 'register',
  initialRole = 'student',
  onClose,
  onSuccess,
}: {
  initialMode?: 'login' | 'register';
  initialRole?: UserRole;
  onClose: () => void;
  onSuccess: (role: UserRole) => void;
}) {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [role, setRole] = useState<UserRole>(initialRole);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [university, setUniversity] = useState('RGPV Bhopal');
  const [branch, setBranch] = useState('Computer Science & Engineering');
  const [semester, setSemester] = useState(4);
  const [cohortCode, setCohortCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const u = await login(email.trim(), password);
        onSuccess(u.role);
      } else {
        const u = await register({
          name: name.trim(),
          email: email.trim(),
          password,
          role,
          university: university.trim() || 'RGPV Bhopal',
          branch: branch.trim() || 'Computer Science & Engineering',
          semester,
          cohortCode: cohortCode.trim() || undefined,
        });
        onSuccess(u.role);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to authenticate right now.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-dialog-title"
    >
      <div className="w-full max-w-md bg-surface border border-line rounded-xl p-6 shadow-xl relative max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute top-4 right-4 p-2 text-ink-muted hover:text-ink rounded-lg hover:bg-surface-subtle transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <p className="text-xs font-medium text-cobalt mb-1">CourseGraph Account</p>
        <h2 id="auth-dialog-title" className="text-xl font-semibold text-ink tracking-tight">
          {mode === 'login' ? 'Sign in to your workspace' : 'Create your account'}
        </h2>
        <p className="text-sm text-ink-secondary mt-1">
          {mode === 'login'
            ? 'Resume your syllabus roadmap, adaptive quizzes, and streak.'
            : 'Start with a curated RGPV semester syllabus or upload your own.'}
        </p>

        <div className="flex items-center gap-1 p-1 bg-surface-subtle rounded-lg mt-5">
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'register'
                ? 'bg-surface text-ink shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Create Account
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'login'
                ? 'bg-surface text-ink shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Sign In
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                  I am joining as
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRole('student')}
                    className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      role === 'student'
                        ? 'border-cobalt bg-cobalt-wash text-cobalt'
                        : 'border-line bg-surface text-ink-secondary hover:border-line-strong'
                    }`}
                  >
                    Student
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('teacher')}
                    className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      role === 'teacher'
                        ? 'border-cobalt bg-cobalt-wash text-cobalt'
                        : 'border-line bg-surface text-ink-secondary hover:border-line-strong'
                    }`}
                  >
                    Faculty / Teacher
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="auth-name" className="block text-xs font-medium text-ink-secondary mb-1">
                  Full name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Aarav Sharma"
                  className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg focus:border-cobalt focus:outline-none"
                />
              </div>
            </>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-ink-secondary mb-1">
              University or personal email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@college.edu.in"
              className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg focus:border-cobalt focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-ink-secondary mb-1">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={mode === 'register' ? 6 : 1}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter password'}
              className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg focus:border-cobalt focus:outline-none"
            />
          </div>

          {mode === 'register' && (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label
                    htmlFor="auth-university"
                    className="block text-xs font-medium text-ink-secondary mb-1"
                  >
                    University
                  </label>
                  <input
                    id="auth-university"
                    type="text"
                    value={university}
                    onChange={(e) => setUniversity(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg focus:border-cobalt focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="auth-semester"
                    className="block text-xs font-medium text-ink-secondary mb-1"
                  >
                    Semester
                  </label>
                  <select
                    id="auth-semester"
                    value={semester}
                    onChange={(e) => setSemester(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-sm bg-surface border border-line rounded-lg focus:border-cobalt focus:outline-none tabular-nums"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                      <option key={s} value={s}>
                        Sem {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="auth-branch" className="block text-xs font-medium text-ink-secondary mb-1">
                  Department / Branch
                </label>
                <input
                  id="auth-branch"
                  type="text"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg focus:border-cobalt focus:outline-none"
                />
              </div>

              {role === 'student' && (
                <div>
                  <label
                    htmlFor="auth-cohort"
                    className="block text-xs font-medium text-ink-secondary mb-1"
                  >
                    Class join code <span className="text-ink-muted font-normal">(optional)</span>
                  </label>
                  <input
                    id="auth-cohort"
                    type="text"
                    value={cohortCode}
                    onChange={(e) => setCohortCode(e.target.value.toUpperCase())}
                    placeholder="e.g. CS402-A1B2"
                    className="w-full px-3 py-2 text-sm font-mono bg-surface border border-line rounded-lg focus:border-cobalt focus:outline-none"
                  />
                </div>
              )}
            </>
          )}

          {error && (
            <p className="text-xs text-gap bg-gap-wash border border-red-200 rounded-lg px-3 py-2" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-cobalt hover:bg-cobalt-hover disabled:opacity-60 rounded-lg transition-colors"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{mode === 'login' ? 'Signing in...' : 'Creating account...'}</span>
              </>
            ) : (
              <>
                <span>{mode === 'login' ? 'Sign In' : 'Create Account'}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
