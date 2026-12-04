import { ChevronLeft, ChevronRight, CornerDownRight, Eye, Menu } from 'lucide-react'
import type { Question } from '../types'

/** W03 "Live preview": the selected question as the surveyor will see it (M04/M05). */
export function PhonePreview({ questions, index }: { questions: Question[]; index: number }) {
  const q = questions[index]
  const parentIndex = q?.condition ? questions.findIndex((x) => x.id === q.condition!.question_id) : -1
  const parent = parentIndex >= 0 ? questions[parentIndex] : undefined
  const parentOption = parent?.options.find((o) => o.id === q?.condition?.option_id)

  return (
    <section className="rounded-[20px] border bg-card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Eye className="size-5" aria-hidden /> Live preview
        </h2>
        {q && <span className="text-sm text-muted-foreground">Showing Q{index + 1}</span>}
      </div>

      <div className="mx-auto w-full max-w-[300px] rounded-[40px] border-[10px] border-zinc-900 bg-background">
        <div className="flex items-center justify-between px-4 pt-4 text-xs text-muted-foreground">
          <Menu className="size-4" aria-hidden />
          <span>
            Q {index + 1} of {questions.length}
          </span>
          <span className="w-4" />
        </div>
        <div className="m-3 min-h-64 rounded-2xl border bg-card p-4">
          {q ? (
            <>
              <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                Question {index + 1}
              </p>
              {parent && (
                <p className="mt-1 inline-flex items-center gap-1 rounded-md bg-primary-tint px-2 py-0.5 text-xs text-primary">
                  <CornerDownRight className="size-3" aria-hidden />
                  Shown because Q{parentIndex + 1} = {parentOption?.label}
                </p>
              )}
              <p className="mt-2 font-semibold">{q.text || 'Untitled question'}</p>
              {q.type === 'open_text' ? (
                <div className="mt-3 min-h-20 rounded-xl border px-3 py-2 text-sm text-muted-foreground">
                  Answer will be typed or spoken
                </div>
              ) : (
                <>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {q.type === 'multi_choice' ? 'Select all that apply' : 'Select one'}
                  </p>
                  <ul className="mt-3 space-y-2">
                    {q.options.map((o) => (
                      <li key={o.id} className="rounded-xl border px-3 py-2 text-sm">
                        {o.label}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Add a question to preview it.</p>
          )}
        </div>
        <div className="flex gap-2 px-3 pb-4">
          <span className="flex flex-1 items-center justify-center gap-1 rounded-xl border py-2 text-sm">
            <ChevronLeft className="size-4" /> Previous
          </span>
          <span className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-primary py-2 text-sm text-primary-foreground">
            Next <ChevronRight className="size-4" />
          </span>
        </div>
      </div>
      <p className="mt-3 text-center text-sm text-muted-foreground">
        Updates as you edit · select any question to preview it
      </p>
    </section>
  )
}
