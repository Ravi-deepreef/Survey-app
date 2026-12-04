// Mirrors backend USERNAME_RE in app/schemas/users.py: lowercase English letters, digits,
// . _ - and Hindi (Devanagari U+0900-U+097F). Checked on the NFC form, like the backend.
const USERNAME_RE = /^[a-z0-9._ऀ-ॿ-]{1,64}$/

export type SurveyorErrors = Partial<Record<'name' | 'username' | 'password', string>>

export function validateSurveyor(f: { name: string; username: string; password: string }): SurveyorErrors {
  const errors: SurveyorErrors = {}
  if (!f.name.trim()) errors.name = 'Enter a name'
  const u = f.username.trim().normalize('NFC')
  if (!u) errors.username = 'Enter a username'
  else if (!USERNAME_RE.test(u)) errors.username = 'Only lowercase English or Hindi letters, digits, dots, dashes or underscores'
  if (f.password.length < 8) errors.password = 'Use at least 8 characters'
  return errors
}

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'

export function generatePassword(length = 12): string {
  const bytes = crypto.getRandomValues(new Uint32Array(length))
  return Array.from(bytes, (b) => CHARS[b % CHARS.length]).join('')
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')

export function timeAgo(iso: string | null, now = Date.now()): string {
  if (!iso) return 'Never'
  const mins = Math.round((now - Date.parse(iso)) / 60_000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.round(hours / 24)
  if (days === 1) return 'Yesterday'
  if (days < 30) return `${days} days ago`
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}
