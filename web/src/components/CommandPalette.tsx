import { useQuery } from '@tanstack/react-query'
import { BarChart3, ClipboardList, Settings, User, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '@/api/client'
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'

type SearchResult = {
  surveys: { id: number; code: string; title: string; status: string }[]
  surveyors: { id: number; name: string; username: string }[]
}

const PAGES = [
  { to: '/surveys', label: 'Surveys', icon: ClipboardList },
  { to: '/surveyors', label: 'Surveyors', icon: Users },
  { to: '/results', label: 'Results', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
]

function useDebounced<T>(value: T, ms: number) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return debounced
}

/** ⌘K palette: jump to a page, survey or surveyor (GET /search). */
export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const q = useDebounced(query.trim(), 200)

  const { data } = useQuery({
    queryKey: ['search', q],
    queryFn: ({ signal }) =>
      api<SearchResult>(`/search?q=${encodeURIComponent(q)}`, { signal }),
    enabled: open && q !== '',
  })
  const results = q !== '' ? data : undefined

  const go = (to: string) => {
    onOpenChange(false)
    setQuery('')
    navigate(to)
  }

  const pages = PAGES.filter((p) =>
    p.label.toLowerCase().includes(query.trim().toLowerCase()),
  )

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      {/* Server does the matching for surveys/surveyors, so cmdk must not re-filter. */}
      <Command shouldFilter={false}>
        <CommandInput
          placeholder="Search surveys, surveyors or pages..."
          value={query}
          onValueChange={setQuery}
        />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>
          {pages.length > 0 && (
            <CommandGroup heading="Pages">
              {pages.map(({ to, label, icon: Icon }) => (
                <CommandItem key={to} value={`page:${to}`} onSelect={() => go(to)}>
                  <Icon />
                  {label}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {!!results?.surveys.length && (
            <CommandGroup heading="Surveys">
              {results.surveys.map((s) => (
                <CommandItem
                  key={s.id}
                  value={`survey:${s.id}`}
                  onSelect={() => go(`/surveys/${s.id}`)}
                >
                  <ClipboardList />
                  <span className="truncate">{s.title}</span>
                  <span className="ml-auto text-xs text-muted-foreground">{s.code}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {!!results?.surveyors.length && (
            <CommandGroup heading="Surveyors">
              {results.surveyors.map((u) => (
                <CommandItem
                  key={u.id}
                  value={`surveyor:${u.id}`}
                  onSelect={() => go('/surveyors')}
                >
                  <User />
                  <span className="truncate">{u.name}</span>
                  <span className="ml-auto text-xs text-muted-foreground">
                    {u.username}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
