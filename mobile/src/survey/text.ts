// Localised versions of the condition / skip-reason text built in logic/visibility.ts.
import { answerLabel, isVisible, type Answers } from '../logic/visibility';
import type { Question } from './store';

type T = (key: string, vars?: Record<string, string | number>) => string;

/** "Q1 = Yes" / "Q2 includes NGOs" (Hindi: "प्रश्न 1 = हाँ" / "प्रश्न 2 में NGO शामिल"). */
export function conditionText(t: T, q: Question, questions: Question[]): string {
  if (!q.condition) return '';
  const i = questions.findIndex((p) => p.id === q.condition!.question_id);
  const label = questions[i]?.options.find((o) => o.id === q.condition!.option_id)?.label ?? '?';
  return t(q.condition.operator === 'includes' ? 'condition.includes' : 'condition.equals', { n: i + 1, label });
}

/** The unmet rule up the chain, e.g. "Q1 = No" / "Q1 not answered"; null if there is no parent. */
function skipRule(t: T, q: Question, questions: Question[], answers: Answers): string | null {
  const parent = questions.find((p) => p.id === q.condition?.question_id);
  if (!parent) return null;
  if (!isVisible(parent, questions, answers)) return skipRule(t, parent, questions, answers);
  const n = questions.indexOf(parent) + 1;
  const given = answerLabel(parent, answers[parent.id]);
  return given ? t('condition.equals', { n, label: given }) : t('condition.notAnswered', { n });
}

/** "Skipped – condition not met (Q1 = No)" */
export function skipReason(t: T, q: Question, questions: Question[], answers: Answers): string {
  const rule = skipRule(t, q, questions, answers);
  return rule ? t('skip.reason', { rule }) : t('skip.skipped');
}

/** "Skipped – Q1 = No" */
export function shortSkipReason(t: T, q: Question, questions: Question[], answers: Answers): string {
  const rule = skipRule(t, q, questions, answers);
  return rule ? t('skip.short', { rule }) : t('skip.skipped');
}
