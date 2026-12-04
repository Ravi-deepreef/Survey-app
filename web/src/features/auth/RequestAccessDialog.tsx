import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { api } from '@/api/client'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

// Same simple rule as the backend (backend/app/schemas/access_requests.py).
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

const schema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(255),
  email: z.string().trim().regex(EMAIL_RE, 'Enter a valid email address').max(255),
  note: z.string().trim().max(2000),
})
type FormValues = z.infer<typeof schema>

/** X3: W01 "Request access" form → POST /access-requests (public). */
export function RequestAccessDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', note: '' },
  })

  const close = (next: boolean) => {
    onOpenChange(next)
    if (!next) {
      setSent(false)
      setError(null)
      reset()
    }
  }

  const onSubmit = async (v: FormValues) => {
    setError(null)
    try {
      await api('/access-requests', {
        method: 'POST',
        body: { name: v.name, email: v.email, note: v.note || null },
      })
      setSent(true)
      toast.success('Request sent')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the request')
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Request access</DialogTitle>
          <DialogDescription>
            Tell us who you are. An admin will review your request.
          </DialogDescription>
        </DialogHeader>

        {sent ? (
          <>
            <div className="flex items-start gap-3 rounded-xl bg-primary/10 p-4 text-sm">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
              <p>
                <span className="font-medium">Request sent.</span> An admin will get back to you
                by email.
              </p>
            </div>
            <DialogFooter>
              <Button onClick={() => close(false)}>Done</Button>
            </DialogFooter>
          </>
        ) : (
          <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
            {error && (
              <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
                {error}
              </p>
            )}
            <div className="space-y-2">
              <Label htmlFor="ra-name">Full name</Label>
              <Input id="ra-name" autoComplete="name" aria-invalid={!!errors.name} {...register('name')} />
              {errors.name && <p className="text-sm text-destructive">{errors.name.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="ra-email">Work email</Label>
              <Input
                id="ra-email"
                type="email"
                autoComplete="email"
                aria-invalid={!!errors.email}
                {...register('email')}
              />
              {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="ra-note">Note (optional)</Label>
              <Textarea
                id="ra-note"
                rows={3}
                placeholder="Your role and what you need access to"
                {...register('note')}
              />
              {errors.note && <p className="text-sm text-destructive">{errors.note.message}</p>}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => close(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Sending…' : 'Send request'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
