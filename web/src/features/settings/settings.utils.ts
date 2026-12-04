// Settings (X5): API shape (docs/api-examples.json) and pure form helpers.

export type WorkspaceSettings = {
  workspace_name: string
  workspace_region: string
  confidence_threshold: number
  gemini_model: string
}

/** Form state: every field is the raw input text. */
export type SettingsForm = Record<keyof WorkspaceSettings, string>

export type SettingsErrors = Partial<Record<keyof WorkspaceSettings, string>>

export const MAX_TEXT_LENGTH = 120

const TEXT_FIELDS = [
  ['workspace_name', 'Workspace name'],
  ['workspace_region', 'Region'],
  ['gemini_model', 'Gemini model'],
] as const

export function formatThreshold(value: number): string {
  return value.toFixed(2)
}

/** Number from input text, or null when blank / not a number. */
export function parseThreshold(text: string): number | null {
  if (!text.trim()) return null
  const n = Number(text)
  return Number.isFinite(n) ? n : null
}

export function toForm(s: WorkspaceSettings): SettingsForm {
  return {
    workspace_name: s.workspace_name,
    workspace_region: s.workspace_region,
    confidence_threshold: String(s.confidence_threshold),
    gemini_model: s.gemini_model,
  }
}

/** Same rules as the API: non-empty trimmed text (max 120), threshold 0–1. */
export function validateSettings(form: SettingsForm): SettingsErrors {
  const errors: SettingsErrors = {}
  for (const [field, label] of TEXT_FIELDS) {
    const value = form[field].trim()
    if (!value) errors[field] = `${label} is required`
    else if (value.length > MAX_TEXT_LENGTH)
      errors[field] = `Must be at most ${MAX_TEXT_LENGTH} characters`
  }
  const t = parseThreshold(form.confidence_threshold)
  if (t === null || t < 0 || t > 1) {
    errors.confidence_threshold = 'Enter a number between 0 and 1'
  }
  return errors
}

/** PUT body: only fields that differ from `saved` (text trimmed). Assumes a valid form. */
export function changedFields(
  saved: WorkspaceSettings,
  form: SettingsForm,
): Partial<WorkspaceSettings> {
  const body: Partial<WorkspaceSettings> = {}
  for (const [field] of TEXT_FIELDS) {
    const value = form[field].trim()
    if (value !== saved[field]) body[field] = value
  }
  const t = parseThreshold(form.confidence_threshold)
  if (t !== null && t !== saved.confidence_threshold) body.confidence_threshold = t
  return body
}
