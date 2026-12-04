// Pins ONE text-to-speech voice for a language so every sentence in AI mode sounds the same.
// With only `language: 'hi-IN'`, Android picks a voice per utterance: the first questions
// can come out in a fallback voice that does not speak Hindi clearly (the engine is still
// starting), while later ones use the proper Hindi voice. Passing an explicit `voice`
// identifier avoids that. English keeps the system default (it was never a problem).
import * as Speech from 'expo-speech';

import { speechLocale, type Lang } from '../../i18n';

type VoiceInfo = { identifier: string; language: string; quality?: string };

const norm = (s: string) => s.toLowerCase().replace(/_/g, '-');

/**
 * Best voice for `lang` from the phone's list, or undefined when there is none.
 * Order: on-device over network (works offline, no lag), exact locale (hi-IN) over a bare
 * language, enhanced quality over default; ties break by identifier so the choice is stable.
 */
export function pickVoice(voices: VoiceInfo[], lang: Lang): string | undefined {
  const locale = norm(speechLocale(lang));
  const score = (v: VoiceInfo) =>
    (norm(v.language) === locale ? 4 : 0) +
    (/network/i.test(v.identifier) ? 0 : 2) +
    (v.quality === 'Enhanced' ? 1 : 0);
  const candidates = voices.filter((v) => norm(v.language).split('-')[0] === lang);
  candidates.sort((a, b) => score(b) - score(a) || a.identifier.localeCompare(b.identifier));
  return candidates[0]?.identifier;
}

const cache = new Map<Lang, Promise<string | undefined>>();

/** The pinned voice for `lang` (looked up once per app session). Never rejects. */
export function voiceFor(lang: Lang): Promise<string | undefined> {
  if (lang === 'en' || typeof Speech.getAvailableVoicesAsync !== 'function') return Promise.resolve(undefined);
  let found = cache.get(lang);
  if (!found) {
    found = Speech.getAvailableVoicesAsync()
      .then((voices) => pickVoice(voices ?? [], lang))
      .catch(() => {
        cache.delete(lang); // the engine may not be ready yet: try again next time
        return undefined;
      });
    cache.set(lang, found);
  }
  return found;
}

/**
 * Speak `text` in `lang` with the pinned voice. Returns a cancel function: call it on
 * cleanup so a sentence whose voice lookup is still pending is never spoken.
 */
export function speakIn(lang: Lang, text: string, options: Speech.SpeechOptions = {}): () => void {
  let cancelled = false;
  voiceFor(lang).then((voice) => {
    if (cancelled) return;
    Speech.speak(text, { ...options, language: speechLocale(lang), ...(voice ? { voice } : {}) });
  });
  return () => {
    cancelled = true;
  };
}

/** Tests only: forget the pinned voices. */
export function resetVoiceCache() {
  cache.clear();
}
