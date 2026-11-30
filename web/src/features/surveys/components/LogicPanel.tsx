import { GitBranch } from 'lucide-react'
import type { Question } from '../types'

/** W03 "Logic" card: one line per rule, grouped by the question + answer it depends on. */
export function LogicPanel({ questions }: { questions: Question[] }) {
  const label = (id: number) => `Q${questions.findIndex((q) => q.id === id) + 1}`
  const groups = new Map<string, { when: string; shown: string[] }>()
  for (const [i, q] of questions.entries()) {
    if (!q.condition) continue
    const parent = questions.find((p) => p.id === q.condition!.question_id)
    const opt = parent?.options.find((o) => o.id === q.condition!.option_id)?.label ?? '?'
    const key = `${q.condition.question_id}:${q.condition.option_id}`
    const g = groups.get(key) ?? { when: `${label(q.condition.question_id)} = ${opt}`, shown: [] }
    g.shown.push(`Q${i + 1}`)
    groups.set(key, g)
  }
  const conditional = [...groups.values()].reduce((n, g) => n + g.shown.length, 0)

  return (
    <section className="rounded-[20px] border bg-card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <GitBranch className="size-5" aria-hidden /> Logic
        </h2>
        <span className="text-sm text-muted-foreground">
          {groups.size} rules · {conditional} conditional
        </span>
      </div>
      {groups.size === 0 ? (
        <p className="text-sm text-muted-foreground">No rules yet. Use “Add rule” on a question.</p>
      ) : (
        <ul className="space-y-2">
          {[...groups.values()].map((g) => (
            <li key={g.when} className="rounded-xl border px-4 py-3 text-sm">
              <b>{g.shown.join(', ')}</b> <span className="text-muted-foreground">shown if</span>{' '}
              <b>{g.when}</b>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-sm text-muted-foreground">
        Skipped questions are stored as “Not asked”, so results show the right base for each question.
      </p>
    </section>
  )
}
