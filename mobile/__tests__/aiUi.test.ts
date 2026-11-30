import {
  confidenceLabel,
  estimateSpeechMs,
  formatClock,
  meterLevel,
  sayHint,
} from '../src/components/ai/aiUi';

describe('formatClock', () => {
  it('formats milliseconds as m:ss', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(999)).toBe('0:00');
    expect(formatClock(4000)).toBe('0:04');
    expect(formatClock(59_999)).toBe('0:59');
    expect(formatClock(65_000)).toBe('1:05');
    expect(formatClock(600_000)).toBe('10:00');
  });

  it('never goes negative or NaN', () => {
    expect(formatClock(-500)).toBe('0:00');
    expect(formatClock(Number.NaN)).toBe('0:00');
  });
});

describe('estimateSpeechMs', () => {
  it('estimates about 14 characters per second', () => {
    expect(estimateSpeechMs('a'.repeat(140))).toBe(10_000);
    expect(estimateSpeechMs('a'.repeat(84))).toBe(6_000);
  });

  it('rounds up to whole seconds with a 1 s minimum', () => {
    expect(estimateSpeechMs('')).toBe(1_000);
    expect(estimateSpeechMs('Yes')).toBe(1_000);
    expect(estimateSpeechMs('a'.repeat(15))).toBe(2_000);
  });
});

describe('confidenceLabel', () => {
  it('shows a confident answer as "n% confidence"', () => {
    expect(confidenceLabel(0.92)).toBe('92% confidence');
    expect(confidenceLabel(0.7)).toBe('70% confidence');
  });

  it('flags a value below the threshold as Low', () => {
    expect(confidenceLabel(0.48)).toBe('Low · 48%');
    expect(confidenceLabel(0.94, 0.95)).toBe('Low · 94%');
  });

  it('clamps out-of-range values', () => {
    expect(confidenceLabel(1.4)).toBe('100% confidence');
    expect(confidenceLabel(-1)).toBe('Low · 0%');
  });
});

describe('meterLevel', () => {
  it('maps dBFS metering to 0..1', () => {
    expect(meterLevel(0)).toBe(1);
    expect(meterLevel(-60)).toBe(0);
    expect(meterLevel(-160)).toBe(0);
    expect(meterLevel(-30)).toBeCloseTo(0.5);
    expect(meterLevel(undefined)).toBeNull();
  });
});

describe('sayHint', () => {
  it('lists the options for a single choice question', () => {
    expect(sayHint('single_choice', ['Yes', 'No'])).toBe('Say Yes or No');
    expect(sayHint('single_choice', ['True', 'False', 'Don’t know'])).toBe('Say True, False or Don’t know');
  });

  it('asks for one or more options for a multi choice question', () => {
    expect(sayHint('multi_choice', ['NGOs', 'Banks'])).toBe('Say one or more options');
  });
});
