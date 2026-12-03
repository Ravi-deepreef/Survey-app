// Loading the survey in the surveyor's language (GET .../by-code/{code}?lang=en|hi).
// The backend returns the same shape with translated title, intro, questions and options,
// and sets "translation_error" when Hindi was asked for but could not be produced (English is returned).
import { useEffect, useReducer } from 'react';

import { api } from '../api/client';
import { useI18n, type Lang } from '../i18n';
import { getCurrentSurvey, setCurrentSurvey, type LoadedSurvey } from './store';

export const surveyListPath = (lang: Lang) => `/mobile/surveys?lang=${lang}`;
export const surveyByCodePath = (code: string, lang: Lang) =>
  `/mobile/surveys/by-code/${encodeURIComponent(code)}?lang=${lang}`;

/** Fetch a survey by code in `lang`, remembering which language was asked for. */
export async function loadSurveyByCode(code: string, lang: Lang): Promise<LoadedSurvey> {
  const survey = await api<LoadedSurvey>(surveyByCodePath(code, lang));
  return { ...survey, requested_lang: lang };
}

/** True when Hindi (or another non-English language) was asked for but the backend fell back to English. */
export const hasTranslationError = (s: LoadedSurvey | null) => !!s?.translation_error;

/**
 * The current survey; if the app language changes after it was loaded, reload it in the new
 * language (same version, same question ids, so answers in progress still match).
 */
export function useCurrentSurvey(): LoadedSurvey | null {
  const { lang } = useI18n();
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const current = getCurrentSurvey();
  const stale = !!current?.requested_lang && current.requested_lang !== lang;
  const code = current?.survey.code;

  useEffect(() => {
    if (!stale || !code) return;
    let alive = true;
    loadSurveyByCode(code, lang)
      .then((s) => {
        if (!alive) return;
        setCurrentSurvey(s);
        rerender();
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [stale, code, lang]);

  return current;
}
