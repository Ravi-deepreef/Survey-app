import {
  aiCapturedLabel,
  formatDuration,
  formatShortDate,
  getSubmitSummary,
  setSubmitSummary,
  shortSkipReason,
  sourceBadge,
  summaryCounts,
} from '../src/components/result/helpers';
import { sampleQuestions } from '../test-utils/questions';

describe('result UI helpers', () => {
  it('formatDuration renders minutes and seconds', () => {
    expect(formatDuration(372)).toBe('6m 12s');
    expect(formatDuration(0)).toBe('0m 0s');
    expect(formatDuration(-5)).toBe('0m 0s');
    expect(formatDuration(59.6)).toBe('1m 0s');
  });

  it('summaryCounts: answered/skipped over visibility, confirmed and AI over answered', () => {
    // Q1 = No hides Q2 and Q3; Q4 answered.
    const answers = { 1: { option_id: 'q1_no' }, 4: { option_id: 'q4_yes' } };
    expect(summaryCounts(sampleQuestions, answers, { 1: 'ai', 4: 'ai_confirmed' })).toEqual({
      answered: 2,
      skipped: 2,
      confirmed: 1,
      ai: 2,
    });
    // Sources of hidden or unanswered questions don't count.
    expect(summaryCounts(sampleQuestions, { 1: { option_id: 'q1_yes' } }, { 1: 'manual', 2: 'ai', 4: 'ai' })).toEqual({
      answered: 1,
      skipped: 1,
      confirmed: 0,
      ai: 0,
    });
  });

  it('sourceBadge maps each source to label, tone and icon', () => {
    expect(sourceBadge('ai')).toEqual({ label: 'AI', tone: 'ai', icon: 'sparkles-outline' });
    expect(sourceBadge('ai_confirmed')).toEqual({ label: 'AI-confirmed', tone: 'confirmed', icon: 'checkmark' });
    expect(sourceBadge('manual')).toEqual({ label: 'Manual', tone: 'manual', icon: 'hand-left-outline' });
    expect(sourceBadge(undefined).label).toBe('Manual');
  });

  it('aiCapturedLabel: "4 of 5"', () => {
    expect(aiCapturedLabel(4, 5)).toBe('4 of 5');
    expect(aiCapturedLabel(0, 0)).toBe('0 of 0');
  });

  it('shortSkipReason drops the "condition not met" wording', () => {
    expect(shortSkipReason('Skipped – condition not met (Q5 = No)')).toBe('Skipped – Q5 = No');
    expect(shortSkipReason('Skipped – condition not met (Q1 not answered)')).toBe('Skipped – Q1 not answered');
    expect(shortSkipReason('Skipped')).toBe('Skipped');
  });

  it('formatShortDate: "Mon 30 Nov"', () => {
    expect(formatShortDate(new Date(2026, 10, 30))).toBe('Mon 30 Nov');
    expect(formatShortDate(new Date(2026, 0, 4))).toBe('Sun 4 Jan');
  });

  it('keeps the last submit summary for M13', () => {
    setSubmitSummary({ answered: 5, ai: 4 });
    expect(getSubmitSummary()).toEqual({ answered: 5, ai: 4 });
    setSubmitSummary(null);
    expect(getSubmitSummary()).toBeNull();
  });
});
