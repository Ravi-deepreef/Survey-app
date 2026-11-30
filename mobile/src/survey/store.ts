// The survey loaded on M02 (GET /mobile/surveys/by-code/{code}), kept for M03 and the question screens.

export type Question = {
  id: number;
  position: number;
  text: string;
  type: 'single_choice' | 'multi_choice';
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
};

let current: LoadedSurvey | null = null;

export function getCurrentSurvey() {
  return current;
}

export function setCurrentSurvey(survey: LoadedSurvey | null) {
  current = survey;
}
