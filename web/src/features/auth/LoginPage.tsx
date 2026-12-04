import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, Eye, EyeOff, History, KeyRound, Lock, Mail, Mic } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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
import { Logo } from '@/components/layout/AppLayout'
import { useAuth } from '@/auth/context'
import { getGoogleIdToken } from './google'
import { RequestAccessDialog } from './RequestAccessDialog'

const schema = z.object({
  email: z.string().trim().min(1, 'Enter your email'),
  password: z.string().min(1, 'Enter your password'),
  remember: z.boolean(),
})
type FormValues = z.infer<typeof schema>

export default function LoginPage() {
  const { status, login, loginWithGoogle } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [showPassword, setShowPassword] = useState(false)
  const [forgotOpen, setForgotOpen] = useState(false)
  const [requestOpen, setRequestOpen] = useState(false)
  const [ssoBusy, setSsoBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '', remember: true },
  })

  const remember = useWatch({ control, name: 'remember' })

  if (status === 'signed-in') return <Navigate to="/surveys" replace />

  const goToApp = () => {
    const from = (location.state as { from?: string } | null)?.from
    navigate(from && from !== '/login' ? from : '/surveys', { replace: true })
  }

  const onSubmit = async (v: FormValues) => {
    setError(null)
    try {
      await login(v.email, v.password, v.remember)
      goToApp()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign in failed')
    }
  }

  // X8: Google SSO for admins. Without a client id the spec allows "coming soon".
  const onSso = async () => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
    if (!clientId) {
      toast('SSO coming soon')
      return
    }
    setError(null)
    setSsoBusy(true)
    try {
      await loginWithGoogle(await getGoogleIdToken(clientId))
      goToApp()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Google sign-in failed')
    } finally {
      setSsoBusy(false)
    }
  }

  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      {/* Brand panel (W01 left). "Works offline" / "6 languages" removed per spec. */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-[#1e1b4b] p-16 text-white lg:flex">
        <div className="absolute -top-40 -right-40 size-[520px] rounded-full bg-primary/25" aria-hidden />
        <div className="relative flex items-center gap-4">
          <Logo />
          <span className="rounded-full border border-white/30 px-3 py-1 text-sm text-indigo-100">
            Admin console
          </span>
        </div>

        <div className="relative">
          <div className="mb-14 grid size-28 place-items-center rounded-full bg-primary shadow-[0_0_0_24px_rgba(79,70,229,.25)]">
            <Mic className="size-12" aria-hidden />
          </div>
          <p className="text-5xl font-bold tracking-tight">Field surveys that listen.</p>
          <p className="mt-4 text-xl text-indigo-200">
            Voice-first data collection for rural research teams.
          </p>
        </div>

        <div className="relative flex items-center gap-3 border-t border-white/15 pt-8 text-lg">
          <span className="grid size-11 place-items-center rounded-xl border border-white/20">
            <History className="size-5" aria-hidden />
          </span>
          Versioned, auditable surveys
        </div>
      </section>

      {/* Sign-in card (W01 right) */}
      <section className="flex flex-col items-center justify-center bg-background p-6">
        <div className="w-full max-w-md rounded-[20px] border bg-card p-10 shadow-sm">
          <Logo />
          <h1 className="mt-8 text-3xl font-semibold tracking-tight">
            Sign in to the admin console
          </h1>
          <p className="mt-2 text-muted-foreground">
            Welcome back. Use your work email to manage surveys, surveyors and results.
          </p>

          <form className="mt-8 space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
            {error && (
              <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
                {error}
              </p>
            )}

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <div className="relative">
                <Mail className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input
                  id="email"
                  type="email"
                  autoComplete="username"
                  placeholder="admin@survey.app"
                  className="h-12 rounded-xl pl-10"
                  aria-invalid={!!errors.email}
                  {...register('email')}
                />
              </div>
              {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <button
                  type="button"
                  className="text-sm font-medium text-primary hover:underline"
                  onClick={() => setForgotOpen(true)}
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  className="h-12 rounded-xl px-10"
                  aria-invalid={!!errors.password}
                  {...register('password')}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground"
                  onClick={() => setShowPassword((s) => !s)}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="text-sm text-destructive">{errors.password.message}</p>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Checkbox
                id="remember"
                checked={remember}
                onCheckedChange={(c) => setValue('remember', c === true)}
              />
              <Label htmlFor="remember" className="font-normal">
                Remember me
              </Label>
            </div>

            <Button type="submit" disabled={isSubmitting} className="h-14 w-full rounded-[14px] text-base">
              {isSubmitting ? 'Signing in…' : 'Sign in'}
              <ArrowRight className="size-4" />
            </Button>
          </form>

          <div className="my-6 flex items-center gap-3 text-sm text-muted-foreground">
            <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
          </div>

          <Button
            variant="outline"
            className="h-14 w-full rounded-[14px] text-base"
            disabled={ssoBusy}
            onClick={onSso}
          >
            <KeyRound className="size-4" />
            Continue with SSO
          </Button>
          <p className="mt-6 text-center text-sm text-muted-foreground">
            New to the workspace?{' '}
            <button
              type="button"
              className="font-medium text-primary hover:underline"
              onClick={() => setRequestOpen(true)}
            >
              Request access
            </button>
          </p>
        </div>
        <p className="mt-10 text-sm text-muted-foreground">© 2026 Survey-app</p>
      </section>

      <RequestAccessDialog open={requestOpen} onOpenChange={setRequestOpen} />

      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Forgot your password?</DialogTitle>
            <DialogDescription>
              Contact your admin. They can reset it for you and give you a temporary password.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setForgotOpen(false)}>Got it</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
