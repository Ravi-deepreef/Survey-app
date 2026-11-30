import {
  BarChart3,
  Bell,
  ChevronDown,
  ChevronsUpDown,
  CircleHelp,
  ClipboardList,
  LogOut,
  Search,
  Settings,
  Users,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { CommandPalette } from '@/components/CommandPalette'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth } from '@/auth/context'
import { HELP_URL, WORKSPACE_NAME, WORKSPACE_REGION } from '@/config'
import { cn } from '@/lib/utils'

const NAV = [
  { to: '/surveys', label: 'Surveys', icon: ClipboardList },
  { to: '/surveyors', label: 'Surveyors', icon: Users },
  { to: '/results', label: 'Results', icon: BarChart3 },
]

const PAGE_TITLES: Record<string, string> = {
  surveys: 'Surveys',
  surveyors: 'Surveyors',
  results: 'Results',
  settings: 'Settings',
  'change-password': 'Change password',
}

const initials = (s: string) =>
  s
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground">
        <ClipboardList className="size-5" />
      </span>
      <span className="text-xl font-semibold tracking-tight">Survey-app</span>
    </div>
  )
}

const linkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex items-center gap-3 rounded-xl px-4 py-3 text-[15px] font-medium transition-colors',
    isActive
      ? 'bg-primary-tint text-primary'
      : 'text-secondary-foreground hover:bg-muted',
  )

export function AppLayout() {
  const { user, logout } = useAuth()
  const { pathname } = useLocation()
  const pageTitle = PAGE_TITLES[pathname.split('/')[1]] ?? ''
  const [paletteOpen, setPaletteOpen] = useState(false)

  // ⌘K / Ctrl+K toggles the command palette from anywhere in the app.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setPaletteOpen((o) => !o)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="flex min-h-svh bg-background">
      {/* Sidebar (W02 chrome) */}
      <aside className="flex w-72 shrink-0 flex-col border-r bg-card p-5">
        <Logo className="px-2" />

        <div className="mt-6 flex items-center gap-3 rounded-2xl border p-3">
          <span className="grid size-10 place-items-center rounded-lg bg-primary-tint text-sm font-semibold text-primary">
            {initials(WORKSPACE_NAME)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{WORKSPACE_NAME}</p>
            <p className="truncate text-sm text-muted-foreground">{WORKSPACE_REGION}</p>
          </div>
          <ChevronsUpDown className="size-4 text-muted-foreground" aria-hidden />
        </div>

        <p className="mt-8 px-4 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          Workspace
        </p>
        <nav aria-label="Main" className="mt-2 flex flex-col gap-1">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={linkClass}>
              <Icon className="size-5" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto flex flex-col gap-1 border-t pt-4">
          <a
            href={HELP_URL}
            target="_blank"
            rel="noreferrer"
            className={linkClass({ isActive: false })}
          >
            <CircleHelp className="size-5" aria-hidden />
            Help &amp; docs
          </a>
          <NavLink to="/settings" className={linkClass}>
            <Settings className="size-5" aria-hidden />
            Settings
          </NavLink>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[88px] items-center gap-4 border-b bg-card px-10">
          <p className="text-[15px] text-muted-foreground">
            {WORKSPACE_NAME}
            {pageTitle && (
              <>
                <span className="mx-2">/</span>
                <span className="text-foreground">{pageTitle}</span>
              </>
            )}
          </p>

          <div className="ml-auto flex items-center gap-3">
            <button
              type="button"
              aria-label="Search"
              onClick={() => setPaletteOpen(true)}
              className="hidden h-11 w-80 items-center gap-2 rounded-xl border bg-background px-3 text-left text-muted-foreground hover:bg-muted md:flex"
            >
              <Search className="size-4" aria-hidden />
              <span className="flex-1 text-sm">Search...</span>
              <kbd className="rounded-md border bg-card px-1.5 text-xs">⌘K</kbd>
            </button>
            <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
            <button
              type="button"
              aria-label="Notifications"
              className="grid size-11 place-items-center rounded-xl border text-secondary-foreground hover:bg-muted"
            >
              <Bell className="size-5" />
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger className="flex items-center gap-3 rounded-xl px-2 py-1 text-left hover:bg-muted">
                <Avatar className="size-10">
                  <AvatarFallback className="bg-primary-tint font-semibold text-primary">
                    {initials(user?.name ?? '?')}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden sm:block">
                  <span className="block text-sm font-semibold">{user?.name}</span>
                  <span className="block text-xs text-muted-foreground capitalize">
                    {user?.role}
                  </span>
                </span>
                <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <p className="text-sm font-medium">{user?.name}</p>
                  <p className="text-xs text-muted-foreground">{user?.username}</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={logout}>
                  <LogOut className="size-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 px-10 py-10">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
