import {
  conditionText,
  hiddenAnsweredIds,
  isVisible,
  nextVisibleIndex,
  prevVisibleIndex,
  visibleQuestions,
} from '../src/logic/visibility';
import { sampleQuestions as qs } from '../test-utils/questions';

const ids = (list: { id: number }[]) => list.map((q) => q.id);

describe('visibility', () => {
  it('questions without a condition are always visible', () => {
    expect(isVisible(qs[0], qs, {})).toBe(true);
    expect(isVisible(qs[3], qs, {})).toBe(true);
  });

  it('equals: shown only when the parent answer matches', () => {
    expect(isVisible(qs[1], qs, {})).toBe(false);
    expect(isVisible(qs[1], qs, { 1: { option_id: 'q1_no' } })).toBe(false);
    expect(isVisible(qs[1], qs, { 1: { option_id: 'q1_yes' } })).toBe(true);
  });

  it('includes: shown when the multi answer contains the option', () => {
    const base = { 1: { option_id: 'q1_yes' } };
    expect(isVisible(qs[2], qs, { ...base, 2: { option_ids: ['q2_bank'] } })).toBe(false);
    expect(isVisible(qs[2], qs, { ...base, 2: { option_ids: ['q2_bank', 'q2_ngo'] } })).toBe(true);
  });

  it('nested: hidden when the parent is hidden, even with a stale matching answer', () => {
    const answers = { 1: { option_id: 'q1_no' }, 2: { option_ids: ['q2_ngo'] } };
    expect(isVisible(qs[2], qs, answers)).toBe(false);
    expect(ids(visibleQuestions(qs, answers))).toEqual([1, 4]);
  });

  it('hiddenAnsweredIds lists stale answers to clear', () => {
    const answers = { 1: { option_id: 'q1_no' }, 2: { option_ids: ['q2_ngo'] }, 3: { option_id: 'q3_yes' } };
    expect(hiddenAnsweredIds(qs, answers)).toEqual([2, 3]);
    expect(hiddenAnsweredIds(qs, { 1: { option_id: 'q1_yes' } })).toEqual([]);
  });

  it('next / prev skip hidden questions', () => {
    const no = { 1: { option_id: 'q1_no' } };
    expect(nextVisibleIndex(qs, no, 0)).toBe(3);
    expect(prevVisibleIndex(qs, no, 3)).toBe(0);
    expect(nextVisibleIndex(qs, no, 3)).toBe(-1);
    expect(prevVisibleIndex(qs, no, 0)).toBe(-1);
    expect(nextVisibleIndex(qs, { 1: { option_id: 'q1_yes' } }, 0)).toBe(1);
  });

  it('conditionText describes the rule', () => {
    expect(conditionText(qs[1], qs)).toBe('Q1 = Yes');
    expect(conditionText(qs[2], qs)).toBe('Q2 includes NGOs');
  });
});
