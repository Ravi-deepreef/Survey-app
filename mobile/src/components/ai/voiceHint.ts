// One-time check that the phone has a text-to-speech voice for the surveyor's language.
// expo-speech still speaks without one (it falls back to another voice), so this only
// decides whether to show a small hint, once per app session.
import * as Speech from 'expo-speech';

import type { Lang } from '../../i18n';
import { hasVoiceFor } from './aiUi';

let shown = false;

/** Resolves true the first time a missing voice is found for `lang`; false otherwise. English is never checked. */
export async function shouldShowVoiceHint(lang: Lang): Promise<boolean> {
  if (lang === 'en' || shown || typeof Speech.getAvailableVoicesAsync !== 'function') return false;
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    if (shown || hasVoiceFor(voices ?? [], lang)) return false;
    shown = true;
    return true;
  } catch {
    return false;
  }
}

/** Tests only: forget that the hint was shown. */
export function resetVoiceHint() {
  shown = false;
}
