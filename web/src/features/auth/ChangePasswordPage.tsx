import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/auth/context'

// Matches MIN_PASSWORD_LENGTH in backend/app/services/auth_extras.py.
const MIN_LENGTH = 8

const schema = z
  .object({
    current: z.string().min(1, 'Enter your current password'),
    next: z.string().min(MIN_LENGTH, `Use at least ${MIN_LENGTH} characters`),
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, {
    path: ['confirm'],
    message: 'Passwords do not match',
  })
type FormValues = z.infer<typeof schema>

/** X2: forced (must_change_password) or voluntary password change. */
export default function ChangePasswordPage() {
  const { user, changePassword } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const forced = !!user?.must_change_password

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { current: '', next: '', confirm: '' },
  })

  const onSubmit = async (v: FormValues) => {
    setError(null)
    try {
      await changePassword(v.current, v.next)
      toast.success('Password updated')
      navigate('/surveys', { replace: true })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not change password')
    }
  }

  const field = (id: keyof FormValues, label: string, autoComplete: string) => (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="password"
        autoComplete={autoComplete}
        className="h-12 rounded-xl"
        aria-invalid={!!errors[id]}
        {...register(id)}
      />
      {errors[id] && <p className="text-sm text-destructive">{errors[id]?.message}</p>}
    </div>
  )

  return (
    <div className="max-w-md">
      <PageHeader
        title="Change password"
        description={
          forced
            ? 'Your password was reset. Choose a new password to continue.'
            : 'Update the password you use to sign in.'
        }
      />
      <form
        className="space-y-5 rounded-[20px] border bg-card p-8"
        onSubmit={handleSubmit(onSubmit)}
        noValidate
      >
        {error && (
          <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </p>
        )}
        {field('current', 'Current password', 'current-password')}
        {field('next', 'New password', 'new-password')}
        {field('confirm', 'Confirm new password', 'new-password')}
        <Button type="submit" disabled={isSubmitting} className="h-12 w-full rounded-[14px]">
          {isSubmitting ? 'Updating…' : 'Update password'}
        </Button>
      </form>
    </div>
  )
}
