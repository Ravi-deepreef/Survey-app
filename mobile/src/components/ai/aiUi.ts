// Pure helpers for the AI-mode screens (M07–M11). No React here.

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
export function confidenceLabel(confidence: number, threshold = CONFIDENCE_THRESHOLD): string {
  return confidence >= threshold ? `${pct(confidence)}% confidence` : `Low · ${pct(confidence)}%`;
}

/** expo-audio metering (dBFS, about -160..0) → 0..1, or null when metering is unavailable. */
export function meterLevel(db: number | undefined | null): number | null {
  if (db === undefined || db === null || !Number.isFinite(db)) return null;
  return Math.min(1, Math.max(0, (db + 60) / 60));
}

/** "Say Yes or No" for a single choice question, "Say one or more options" for multi. */
export function sayHint(type: string, labels: string[]): string {
  if (type !== 'single_choice' || labels.length === 0) return 'Say one or more options';
  if (labels.length === 1) return `Say ${labels[0]}`;
  return `Say ${labels.slice(0, -1).join(', ')} or ${labels[labels.length - 1]}`;
}
