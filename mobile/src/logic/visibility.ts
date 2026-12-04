import type { AnswerValue, Question } from '../survey/store';

/** Answers by question id. */
export type Answers = Record<number, AnswerValue | undefined>;

export const isAnswered = (answers: Answers, questionId: number) => !!answers[questionId];

/** Chosen option ids; [] for no answer or an open-text answer ({ text }). */
export const selectedIds = (value: AnswerValue | undefined): string[] =>
  !value ? [] : 'option_id' in value ? [value.option_id] : 'option_ids' in value ? value.option_ids : [];

/**
 * PROJECT_CONTEXT §6: visible if there is no condition, or the parent is visible
 * AND the parent's answer meets the condition (equals = single, includes = multi).
 */
export function isVisible(q: Question, questions: Question[], answers: Answers): boolean {
  if (!q.condition) return true;
  const parent = questions.find((p) => p.id === q.condition!.question_id);
  if (!parent || !isVisible(parent, questions, answers)) return false;
  return selectedIds(answers[parent.id]).includes(q.condition.option_id);
}

export const visibleQuestions = (questions: Question[], answers: Answers) =>
  questions.filter((q) => isVisible(q, questions, answers));

/** Answered questions that are now hidden: their answers must be cleared. */
export const hiddenAnsweredIds = (questions: Question[], answers: Answers) =>
  questions.filter((q) => answers[q.id] && !isVisible(q, questions, answers)).map((q) => q.id);

/** Index of the next visible question after `from`, or -1. */
export function nextVisibleIndex(questions: Question[], answers: Answers, from: number) {
  for (let i = from + 1; i < questions.length; i++) {
    if (isVisible(questions[i], questions, answers)) return i;
  }
  return -1;
}

/** Index of the previous visible question before `from`, or -1. */
export function prevVisibleIndex(questions: Question[], answers: Answers, from: number) {
  for (let i = from - 1; i >= 0; i--) {
    if (isVisible(questions[i], questions, answers)) return i;
  }
  return -1;
}

/** "Q1 = Yes" / "Q2 includes NGOs" */
export function conditionText(q: Question, questions: Question[]): string {
  if (!q.condition) return '';
  const i = questions.findIndex((p) => p.id === q.condition!.question_id);
  const label = questions[i]?.options.find((o) => o.id === q.condition!.option_id)?.label ?? '?';
  return `Q${i + 1} ${q.condition.operator === 'includes' ? 'includes' : '='} ${label}`;
}

/** Labels of the chosen options, e.g. "NGOs, Banks"; the text itself for an open-text answer. */
export const answerLabel = (q: Question, value: AnswerValue | undefined) =>
  value && 'text' in value
    ? value.text
    : q.options
        .filter((o) => selectedIds(value).includes(o.id))
        .map((o) => o.label)
        .join(', ');

/**
 * Why a hidden question is skipped, naming the first unmet rule up the chain:
 * "Skipped – condition not met (Q1 = No)".
 */
export function skipReason(q: Question, questions: Question[], answers: Answers): string {
  const parent = questions.find((p) => p.id === q.condition?.question_id);
  if (!parent) return 'Skipped';
  if (!isVisible(parent, questions, answers)) return skipReason(parent, questions, answers);
  const n = questions.indexOf(parent) + 1;
  const given = answerLabel(parent, answers[parent.id]);
  return `Skipped – condition not met (Q${n} ${given ? `= ${given}` : 'not answered'})`;
}
