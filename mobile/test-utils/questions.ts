import type { Question } from '../src/survey/store';

const q = (
  id: number,
  text: string,
  type: Question['type'],
  options: [string, string][],
  condition: Question['condition'] = null,
  extra: Partial<Question> = {},
): Question => ({
  id,
  position: id,
  text,
  type,
  required: true,
  options: options.map(([oid, label]) => ({ id: oid, label })),
  condition,
  help_text: null,
  section: null,
  correct_option_id: null,
  ...extra,
});

/**
 * Q1 single (Yes/No)
 * Q2 multi, shown if Q1 = Yes
 * Q3 single, shown if Q2 includes NGOs   (nested: also needs Q1 = Yes)
 * Q4 single, always shown
 */
export const sampleQuestions: Question[] = [
  q(1, 'Exposed to financial awareness sessions?', 'single_choice', [['q1_yes', 'Yes'], ['q1_no', 'No']], null, {
    section: 'Financial awareness',
  }),
  q(2, 'Who organized the sessions?', 'multi_choice', [['q2_ngo', 'NGOs'], ['q2_bank', 'Banks']], {
    question_id: 1,
    operator: 'equals',
    option_id: 'q1_yes',
  }),
  q(3, 'Was the NGO session useful?', 'single_choice', [['q3_yes', 'Useful'], ['q3_no', 'Not useful']], {
    question_id: 2,
    operator: 'includes',
    option_id: 'q2_ngo',
  }),
  q(4, 'Was any loan taken in kind?', 'single_choice', [['q4_yes', 'Yes'], ['q4_no', 'No']]),
];

/** An open-ended question (SRV-NAB1 Q9): no options, answer value is { text }. */
export const openTextQuestion: Question = q(9, 'What did you use your last loan for?', 'open_text', []);

/** Q1 single (Yes/No) then the open-text question (always shown). */
export const openTextQuestions: Question[] = [sampleQuestions[0], { ...openTextQuestion, position: 2 }];
