import { useState, type ReactNode } from 'react';
import {
  BookOpen,
  Compass,
  FolderUp,
  LayoutDashboard,
  LogOut,
  Menu,
  Users,
  X,
} from 'lucide-react';
import type { UserProfile } from '../../shared/types';

export type WorkspaceTab = 'dashboard' | 'roadmap' | 'syllabi' | 'quiz' | 'lesson' | 'teacher';

export function AppShell({
  user,
  activeTab,
  breadcrumb,
  headerAction,
  onNavigate,
  onLogout,
  children,
}: {
  user: UserProfile;
  activeTab: WorkspaceTab;
  breadcrumb: string;
  headerAction?: ReactNode;
  onNavigate: (tab: WorkspaceTab) => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{ id: WorkspaceTab; label: string; icon: typeof LayoutDashboard }> =
    user.role === 'teacher'
      ? [
          { id: 'teacher', label: 'Cohorts & Gaps', icon: Users },
          { id: 'syllabi', label: 'Syllabi', icon: FolderUp },
          { id: 'roadmap', label: 'Roadmap Preview', icon: Compass },
        ]
      : [
          { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { id: 'roadmap', label: 'Knowledge Map', icon: Compass },
          { id: 'syllabi', label: 'Syllabi', icon: FolderUp },
          { id: 'lesson', label: 'Micro-Lessons', icon: BookOpen },
        ];

  function handleNav(tab: WorkspaceTab) {
    onNavigate(tab);
    setMobileOpen(false);
  }

  return (
    <div className="min-h-screen bg-canvas flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-60 shrink-0 flex-col bg-surface border-r border-line sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-line">
          <span className="font-display text-lg font-bold tracking-tight text-ink">
            CourseGraph
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Workspace navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              activeTab === item.id || (activeTab === 'quiz' && item.id === 'roadmap');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-cobalt-wash text-cobalt'
                    : 'text-ink-secondary hover:text-ink hover:bg-surface-subtle'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-line">
          <div className="mb-3 px-1">
            <p className="text-sm font-medium text-ink truncate">{user.name}</p>
            <p className="text-xs text-ink-muted truncate">
              {user.role === 'teacher' ? 'Faculty' : `Student · Sem ${user.semester}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/35"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[80vw] bg-surface h-full flex flex-col border-r border-line shadow-xl">
            <div className="h-16 px-5 flex items-center justify-between border-b border-line">
              <span className="font-display text-lg font-bold tracking-tight text-ink">
                CourseGraph
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 text-ink-muted hover:text-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      active ? 'bg-cobalt-wash text-cobalt' : 'text-ink-secondary hover:bg-surface-subtle'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-line">
              <p className="text-sm font-medium text-ink truncate px-1 mb-2">{user.name}</p>
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-surface-subtle rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-surface/95 backdrop-blur-sm border-b border-line px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-ink-secondary hover:text-ink rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <p className="text-sm font-medium text-ink-secondary truncate">{breadcrumb}</p>
          </div>
          {headerAction && <div className="shrink-0">{headerAction}</div>}
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8">{children}</main>
      </div>
    </div>
  );
}
