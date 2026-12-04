// Pure helpers for the AI-mode screens (M07–M11). No React here.

import { translate, type Lang } from '../../i18n';
import { CONFIDENCE_THRESHOLD } from '../../logic/aiMachine';

/** Speech rate used to estimate how long text-to-speech takes (~14 characters per second). */
export const SPEECH_CHARS_PER_SECOND = 14;

/** Milliseconds as m:ss, e.g. 4000 → "0:04". */
export function formatClock(ms: number): string {
  const total = Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 1000)) : 0;
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Rough text-to-speech duration, whole seconds, at least 1 s. */
export function estimateSpeechMs(text: string): number {
  return Math.max(1, Math.ceil(text.length / SPEECH_CHARS_PER_SECOND)) * 1000;
}

const pct = (c: number) => Math.round(Math.min(1, Math.max(0, c)) * 100);

/** "92% confidence" when at/above the threshold, "Low · 48%" below it. */
export function confidenceLabel(confidence: number, threshold = CONFIDENCE_THRESHOLD, lang: Lang = 'en'): string {
  const key = confidence >= threshold ? 'ai.confidence' : 'ai.confidenceLow';
  return translate(lang, key, { pct: pct(confidence) });
}

/** expo-audio metering (dBFS, about -160..0) → 0..1, or null when metering is unavailable. */
export function meterLevel(db: number | undefined | null): number | null {
  if (db === undefined || db === null || !Number.isFinite(db)) return null;
  return Math.min(1, Math.max(0, (db + 60) / 60));
}

/** "Yes or No", "A, B or C" — with the language's word for "or". */
export function joinOr(labels: string[], lang: Lang): string {
  if (labels.length <= 1) return labels.join('');
  return `${labels.slice(0, -1).join(', ')} ${translate(lang, 'ai.or')} ${labels[labels.length - 1]}`;
}

/**
 * "Say Yes or No" for a single choice question, "Say one or more options" for multi.
 * Hindi: "हाँ या नहीं बोलें". Open-text questions: "Speak the answer".
 */
export function sayHint(type: string, labels: string[], lang: Lang = 'en'): string {
  if (type === 'open_text') return translate(lang, 'ai.hint.open');
  if (type !== 'single_choice' || labels.length === 0) return translate(lang, 'ai.hint.multi');
  return translate(lang, 'ai.hint.say', { options: joinOr(labels, lang) });
}

/** What text-to-speech reads: the question, then "Options: A, B or C." in the language. */
export function spokenQuestion(text: string, labels: string[], lang: Lang): string {
  if (labels.length === 0) return text;
  return `${text} ${translate(lang, 'ai.speak.options')} ${joinOr(labels, lang)}${translate(lang, 'ai.speak.end')}`;
}

/** True when expo-speech lists a voice for the language ("hi-IN", "hi_IN", "hi"). */
export function hasVoiceFor(voices: { language: string }[], lang: Lang): boolean {
  return voices.some((v) => v.language.toLowerCase().replace('_', '-').split('-')[0] === lang);
}

/**
 * Split a translated template around one {placeholder}, so the UI can style the
 * filled-in part: splitTemplate('Got it: {answer}', 'answer') → ['Got it: ', ''].
 */
export function splitTemplate(template: string, name: string): [string, string] {
  const at = template.indexOf(`{${name}}`);
  if (at < 0) return [template, ''];
  return [template.slice(0, at), template.slice(at + name.length + 2)];
}
