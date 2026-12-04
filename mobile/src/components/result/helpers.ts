// Pure helpers for M12 (Review & submit) and M13 (Success).

import type { AnswerSource } from '../../logic/aiMachine';
import { isVisible, type Answers } from '../../logic/visibility';
import type { Question } from '../../survey/store';

export { formatDuration } from '../ui';

export type SummaryCounts = { answered: number; skipped: number; confirmed: number; ai: number };

/**
 * M12 chips. `answered` and `skipped` follow visibility (skipped = hidden by a
 * condition); `confirmed` / `ai` only count answered, visible questions.
 * `ai` includes AI-confirmed answers (both were captured by AI).
 */
export function summaryCounts(
  questions: Question[],
  answers: Answers,
  sources: Record<number, AnswerSource | undefined>,
): SummaryCounts {
  const shown = questions.filter((q) => isVisible(q, questions, answers));
  const answered = shown.filter((q) => answers[q.id]);
  const src = (q: Question) => sources[q.id] ?? 'manual';
  return {
    answered: answered.length,
    skipped: questions.length - shown.length,
    confirmed: answered.filter((q) => src(q) === 'ai_confirmed').length,
    ai: answered.filter((q) => src(q) !== 'manual').length,
  };
}

export type BadgeTone = 'ai' | 'confirmed' | 'manual';
export type SourceBadge = {
  label: string;
  tone: BadgeTone;
  /** Ionicons glyph name. */
  icon: 'sparkles-outline' | 'checkmark' | 'hand-left-outline';
};

export function sourceBadge(source: AnswerSource | undefined): SourceBadge {
  if (source === 'ai') return { label: 'AI', tone: 'ai', icon: 'sparkles-outline' };
  if (source === 'ai_confirmed') return { label: 'AI-confirmed', tone: 'confirmed', icon: 'checkmark' };
  return { label: 'Manual', tone: 'manual', icon: 'hand-left-outline' };
}

/** "4 of 5" */
export const aiCapturedLabel = (ai: number, answered: number) => `${ai} of ${answered}`;

/** "Skipped – condition not met (Q5 = No)" → "Skipped – Q5 = No" */
export const shortSkipReason = (reason: string) => reason.replace(/condition not met \((.*)\)$/, '$1');

const DAYS = {
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  hi: ['रवि', 'सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि'],
};
const MONTHS = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  hi: ['जन॰', 'फ़र॰', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुल॰', 'अग॰', 'सित॰', 'अक्टू॰', 'नव॰', 'दिस॰'],
};

/** "Mon 30 Nov" / "सोम 30 नव॰" (no Intl dependency, matches the mockup). */
export const formatShortDate = (d: Date, lang: 'en' | 'hi' = 'en') =>
  `${DAYS[lang][d.getDay()]} ${d.getDate()} ${MONTHS[lang][d.getMonth()]}`;

// ---- What M12 hands to M13 (the submit API doesn't return answer sources) ----

export type SubmitSummary = { answered: number; ai: number };

let lastSummary: SubmitSummary | null = null;
export const getSubmitSummary = () => lastSummary;
export function setSubmitSummary(s: SubmitSummary | null) {
  lastSummary = s;
}
