import { GitBranch, Plus, Trash2, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { earlierQuestions, optionId } from '../builder'
import type { Question } from '../types'

type Props = {
  question: Question
  index: number
  /** Full ordered list, used for the "Show only if" picker. */
  questions: Question[]
  readOnly: boolean
  selected?: boolean
  /** X6: "Asked to ~x% in v1.0", shown in the rule row of conditional questions. */
  hint?: string
  /** X6: "New" / "Edited in v2" tag vs the published version. */
  tag?: string
  onChange: (q: Question) => void
  onRemove: () => void
  onSelect: () => void
}

const selectClass =
  'h-10 rounded-xl border bg-card px-3 text-sm text-foreground disabled:opacity-60'

const short = (s: string, n = 40) => (s.length > n ? `${s.slice(0, n)}…` : s)

export function QuestionCard({
  question: q,
  index,
  questions,
  readOnly,
  selected,
  hint,
  tag,
  onChange,
  onRemove,
  onSelect,
}: Props) {
  const n = index + 1
  const earlier = earlierQuestions(questions, index)
  const target = q.condition ? earlier.find((e) => e.id === q.condition!.question_id) : undefined
  const set = (patch: Partial<Question>) => onChange({ ...q, ...patch })
  const isOpen = q.type === 'open_text'

  const setType = (type: Question['type']) =>
    set(
      type === 'open_text'
        ? { type, options: [], correct_option_id: null }
        : {
            type,
            options: q.options.length ? q.options : [{ id: optionId(), label: 'Option 1' }],
            correct_option_id: type === 'multi_choice' ? null : q.correct_option_id,
          },
    )

  const ruleOn = (targetId: number) => {
    const t = earlier.find((e) => e.id === targetId)!
    set({
      condition: {
        question_id: t.id,
        operator: t.type === 'multi_choice' ? 'includes' : 'equals',
        option_id: t.options[0]?.id ?? '',
      },
    })
  }

  const setOption = (i: number, label: string) =>
    set({ options: q.options.map((o, j) => (j === i ? { ...o, label } : o)) })

  const removeOption = (i: number) => {
    const removed = q.options[i]
    set({
      options: q.options.filter((_, j) => j !== i),
      correct_option_id: q.correct_option_id === removed.id ? null : q.correct_option_id,
    })
  }

  return (
    <div
      data-testid={`question-card-${q.id}`}
      data-dependent={q.condition ? 'true' : 'false'}
      onFocusCapture={onSelect}
      onClick={onSelect}
      className={cn(
        'rounded-[20px] border bg-card p-5 shadow-xs transition-colors',
        q.condition && 'ml-10 border-l-4 border-l-primary/40',
        selected && 'border-primary ring-4 ring-primary/10',
      )}
    >
      {/* Show only if (rule row) */}
      {q.condition && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl bg-primary-tint px-3 py-2 text-sm">
          <GitBranch className="size-4 text-primary" aria-hidden />
          <span className="font-medium text-primary">Show only if</span>
          <select
            aria-label="Rule question"
            className={selectClass}
            disabled={readOnly}
            value={q.condition.question_id}
            onChange={(e) => ruleOn(Number(e.target.value))}
          >
            {earlier.map((e) => (
              <option key={e.id} value={e.id}>
                Q{questions.indexOf(e) + 1} {short(e.text || 'Untitled')}
              </option>
            ))}
          </select>
          <span className="rounded-lg border bg-card px-3 py-2">
            {q.condition.operator === 'includes' ? 'includes' : 'equals'}
          </span>
          <select
            aria-label="Rule answer"
            className={selectClass}
            disabled={readOnly}
            value={q.condition.option_id}
            onChange={(e) => set({ condition: { ...q.condition!, option_id: e.target.value } })}
          >
            {(target?.options ?? []).map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
          {hint && <span className="ml-auto text-xs text-muted-foreground">{hint}</span>}
          {!readOnly && (
            <button
              type="button"
              aria-label="Remove rule"
              className={cn('text-muted-foreground hover:text-destructive', !hint && 'ml-auto')}
              onClick={() => set({ condition: null })}
            >
              <Trash2 className="size-4" />
            </button>
          )}
        </div>
      )}

      {/* Question text */}
      <div className="flex items-center gap-3">
        <span
          className={cn(
            'grid h-9 min-w-9 place-items-center rounded-lg border px-2 text-sm font-semibold',
            selected ? 'border-primary bg-primary text-primary-foreground' : 'bg-muted',
          )}
        >
          Q{n}
        </span>
        <Input
          aria-label={`Question ${n} text`}
          placeholder="Type the question"
          className="h-11 rounded-xl text-base"
          disabled={readOnly}
          value={q.text}
          onChange={(e) => set({ text: e.target.value })}
        />
        {tag && (
          <span className="shrink-0 rounded-lg bg-warning-tint px-2 py-1 text-xs font-medium text-amber-700">
            {tag}
          </span>
        )}
      </div>

      {/* Options (open_text has none) */}
      {!isOpen && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {q.options.map((o, i) => (
            <div key={o.id} className="flex items-center gap-2 rounded-xl border px-3">
              <span
                className={cn(
                  'size-4 shrink-0 border border-muted-foreground/50',
                  q.type === 'single_choice' ? 'rounded-full' : 'rounded',
                )}
                aria-hidden
              />
              <input
                aria-label={`Q${n} option ${i + 1}`}
                className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none disabled:opacity-60"
                disabled={readOnly}
                value={o.label}
                onChange={(e) => setOption(i, e.target.value)}
              />
              {!readOnly && q.options.length > 1 && (
                <button
                  type="button"
                  aria-label={`Remove Q${n} option ${i + 1}`}
                  className="text-muted-foreground hover:text-destructive"
                  onClick={() => removeOption(i)}
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Footer controls */}
      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
        {!readOnly && !isOpen && (
          <button
            type="button"
            className="inline-flex items-center gap-1 font-medium text-primary"
            onClick={() =>
              set({
                options: [...q.options, { id: optionId(), label: `Option ${q.options.length + 1}` }],
              })
            }
          >
            <Plus className="size-4" /> Add option
          </button>
        )}
        {!readOnly && earlier.length > 0 && !q.condition && (
          <button
            type="button"
            className="inline-flex items-center gap-1 font-medium text-primary"
            onClick={() => ruleOn(earlier.at(-1)!.id)}
          >
            <GitBranch className="size-4" /> Add rule
          </button>
        )}

        <input
          aria-label={`Question ${n} section`}
          placeholder="Section"
          className="h-10 w-40 rounded-xl border bg-card px-3 disabled:opacity-60"
          disabled={readOnly}
          value={q.section ?? ''}
          onChange={(e) => set({ section: e.target.value || null })}
        />

        {q.type === 'single_choice' && (
          <select
            aria-label={`Question ${n} correct answer`}
            className={selectClass}
            disabled={readOnly}
            value={q.correct_option_id ?? ''}
            onChange={(e) => set({ correct_option_id: e.target.value || null })}
          >
            <option value="">No correct answer</option>
            {q.options.map((o) => (
              <option key={o.id} value={o.id}>
                Correct: {o.label}
              </option>
            ))}
          </select>
        )}

        <div className="ml-auto flex items-center gap-3">
          <select
            aria-label={`Question ${n} type`}
            className={selectClass}
            disabled={readOnly}
            value={q.type}
            onChange={(e) => setType(e.target.value as Question['type'])}
          >
            <option value="single_choice">Single choice</option>
            <option value="multi_choice">Multiple choice</option>
            <option value="open_text">Open-ended</option>
          </select>
          <label className="flex items-center gap-2">
            <Switch
              aria-label={`Question ${n} required`}
              checked={q.required}
              disabled={readOnly}
              onCheckedChange={(required) => set({ required })}
            />
            Required
          </label>
          {!readOnly && (
            <button
              type="button"
              aria-label={`Delete question ${n}`}
              className="text-muted-foreground hover:text-destructive"
              onClick={onRemove}
            >
              <Trash2 className="size-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
