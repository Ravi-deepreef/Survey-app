import { Check, CornerDownRight } from 'lucide-react'
import { Cell, Pie, PieChart } from 'recharts'
import { cn } from '@/lib/utils'
import type { QuestionResult } from './results.types'
import { PRIMARY, toBarData, toDonutData } from './results.utils'

const TYPE_LABEL: Record<string, string> = {
  single_choice: 'Single choice',
  multi_choice: 'Multiple choice',
  open_text: 'Open-ended',
  text: 'Text',
  number: 'Number',
}

export function QuestionCard({ q }: { q: QuestionResult }) {
  const isMulti = q.type === 'multi_choice'
  const isOpen = q.type === 'open_text'
  const hasCorrect = q.correct_option_id !== null
  const correct = q.options.find((o) => o.id === q.correct_option_id)

  return (
    <article
      className={cn(
        'flex flex-col rounded-2xl border border-[#E4E4E7] bg-white p-5 shadow-xs',
        isMulti && q.options.length > 4 && 'lg:col-span-2',
      )}
      aria-label={`Q${q.position}`}
    >
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-semibold text-[#4F46E5]">
          Q{q.position}
        </span>
        <span className="rounded-md bg-zinc-100 px-2 py-0.5 font-medium text-zinc-700">
          {hasCorrect ? 'True / False' : (TYPE_LABEL[q.type] ?? q.type)}
        </span>
        <span className="ml-auto text-zinc-500">n = {q.n_asked}</span>
      </div>

      <h3 className="mt-3 text-[15px] font-medium leading-snug text-zinc-900">{q.text}</h3>

      {q.condition && (
        <span className="mt-2 inline-flex w-fit items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-[#4F46E5]">
          <CornerDownRight className="size-3" />
          Asked to {q.n_asked} of {q.n_total} ({q.condition})
        </span>
      )}

      {hasCorrect && correct && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
            <Check className="size-3" /> Correct: {correct.label}
          </span>
          {q.pct_correct !== null && (
            <span className="text-zinc-600">
              <strong className="text-zinc-900">{Math.round(q.pct_correct)}%</strong> answered
              correctly
            </span>
          )}
        </div>
      )}

      <div className="mt-4 flex-1">
        {isOpen ? (
          <TextAnswers q={q} />
        ) : isMulti ? (
          <MultiBars q={q} />
        ) : hasCorrect ? (
          <StackedBar q={q} />
        ) : (
          <Donut q={q} />
        )}
      </div>

      {isMulti && (
        <p className="mt-4 text-xs text-zinc-500">Multiple answers allowed — totals exceed 100%</p>
      )}
    </article>
  )
}

function TextAnswers({ q }: { q: QuestionResult }) {
  const answers = q.text_answers ?? []
  if (answers.length === 0) return <p className="text-sm text-zinc-500">No answers yet</p>
  return (
    <div>
      <p className="text-sm font-medium text-zinc-900">
        {q.n_asked} {q.n_asked === 1 ? 'answer' : 'answers'}
      </p>
      <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto text-sm">
        {answers.map((a, i) => (
          <li key={i} className="rounded-lg border border-[#E4E4E7] px-3 py-2 text-zinc-700">
            {a}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Donut({ q }: { q: QuestionResult }) {
  const data = toDonutData(q)
  const total = data.reduce((s, d) => s + d.value, 0)
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative size-[140px] shrink-0">
        <PieChart width={140} height={140}>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius={50}
            outerRadius={66}
            startAngle={90}
            endAngle={-270}
            stroke="none"
            isAnimationActive={false}
          >
            {data.map((d) => (
              <Cell key={d.name} fill={d.fill} />
            ))}
          </Pie>
        </PieChart>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <span className="text-2xl font-semibold text-zinc-900">{total}</span>
          <span className="text-[11px] text-zinc-500">responses</span>
        </div>
      </div>
      <ul className="min-w-[140px] flex-1 space-y-2 text-sm">
        {data.map((d) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: d.fill }} />
            <span className="flex-1 text-zinc-700">{d.name}</span>
            <span className="w-10 text-right font-semibold text-zinc-900">{d.pct}%</span>
            <span className="w-8 text-right text-zinc-500">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function MultiBars({ q }: { q: QuestionResult }) {
  const rows = toBarData(q)
  return (
    <ul className="space-y-3 text-sm">
      {rows.map((r) => (
        <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(120px,1fr)_2fr_auto]">
          <span className="truncate text-zinc-700">{r.label}</span>
          <div className="order-3 col-span-2 h-2 rounded-full bg-zinc-100 sm:order-none sm:col-span-1">
            <div
              className="h-2 rounded-full"
              style={{ width: `${Math.min(100, r.pct)}%`, background: PRIMARY }}
            />
          </div>
          <span className="text-right tabular-nums">
            <strong className="text-zinc-900">{Math.round(r.pct)}%</strong>
            <span className="text-zinc-500"> · {r.count}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

const STACK_COLORS = [PRIMARY, '#F97316', '#A1A1AA', '#8B5CF6']

function StackedBar({ q }: { q: QuestionResult }) {
  // Correct option first, then the rest in API order.
  const opts = [...q.options].sort(
    (a, b) => Number(b.id === q.correct_option_id) - Number(a.id === q.correct_option_id),
  )
  return (
    <div>
      <div className="flex h-8 w-full overflow-hidden rounded-md">
        {opts.map((o, i) => (
          <div
            key={o.id}
            className="flex items-center px-2 text-xs font-semibold text-white"
            style={{ width: `${o.pct}%`, background: STACK_COLORS[i % STACK_COLORS.length] }}
            title={`${o.label}: ${Math.round(o.pct)}% · ${o.count}`}
          >
            {o.pct >= 8 && `${Math.round(o.pct)}%`}
          </div>
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-600">
        {opts.map((o, i) => (
          <li key={o.id} className="flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-sm"
              style={{ background: STACK_COLORS[i % STACK_COLORS.length] }}
            />
            {o.label} <span className="text-zinc-400">· {o.count}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
