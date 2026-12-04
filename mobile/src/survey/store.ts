// The survey loaded on M02 (GET /mobile/surveys/by-code/{code}), kept for M03 and the question screens.

export type Question = {
  id: number;
  position: number;
  text: string;
  type: 'single_choice' | 'multi_choice' | 'open_text';
  required: boolean;
  options: { id: string; label: string }[];
  condition: { question_id: number; operator: 'equals' | 'includes'; option_id: string } | null;
  help_text: string | null;
  section: string | null;
  correct_option_id: string | null;
};

export type LoadedSurvey = {
  survey: {
    id: number;
    code: string;
    title: string;
    description: string | null;
    intro_script: string | null;
  };
  version: { id: number; version_number: number; version_name: string; published_at: string | null };
  questions: Question[];
  /** Language the content came back in (backend sets it when called with ?lang=). */
  lang?: 'en' | 'hi';
  /** Set by the backend when the requested translation failed; content is then English. */
  translation_error?: string | boolean | null;
  /** Language the app asked for (set by loadSurveyByCode), used to reload on a language change. */
  requested_lang?: 'en' | 'hi';
};

let current: LoadedSurvey | null = null;

export function getCurrentSurvey() {
  return current;
}

export function setCurrentSurvey(survey: LoadedSurvey | null) {
  current = survey;
}

// ---- The response being filled (M3) ----

export type AnswerValue = { option_id: string } | { option_ids: string[] } | { text: string };

/** POST /responses body (the fields the app uses). */
export type StartedResponse = {
  id: number;
  public_id: string;
  respondent_name: string;
  respondent_mobile: string;
  started_at: string;
};

/** POST /responses/{id}/submit body. */
export type SubmitResult = {
  id: number;
  public_id: string;
  status: 'submitted';
  started_at: string;
  submitted_at: string;
  duration_seconds: number;
  answers_count: number;
};

let response: StartedResponse | null = null;
let lastSubmit: SubmitResult | null = null;

export const getCurrentResponse = () => response;
export function setCurrentResponse(r: StartedResponse | null) {
  response = r;
}
export const getLastSubmit = () => lastSubmit;
export function setLastSubmit(r: SubmitResult | null) {
  lastSubmit = r;
}
