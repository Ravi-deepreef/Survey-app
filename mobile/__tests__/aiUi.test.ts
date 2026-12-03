import {
  confidenceLabel,
  estimateSpeechMs,
  formatClock,
  hasVoiceFor,
  joinOr,
  meterLevel,
  sayHint,
  splitTemplate,
  spokenQuestion,
} from '../src/components/ai/aiUi';
import { ai } from '../src/i18n/strings/ai';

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

describe('Hindi helpers', () => {
  it('labels confidence in Hindi', () => {
    expect(confidenceLabel(0.92, 0.7, 'hi')).toBe('92% विश्वास');
    expect(confidenceLabel(0.48, 0.7, 'hi')).toBe('कम · 48%');
  });

  it('builds the say hint from the option labels in Hindi', () => {
    expect(sayHint('single_choice', ['हाँ', 'नहीं'], 'hi')).toBe('हाँ या नहीं बोलें');
    expect(sayHint('single_choice', ['सही', 'गलत', 'पता नहीं'], 'hi')).toBe('सही, गलत या पता नहीं बोलें');
    expect(sayHint('multi_choice', ['NGO', 'बैंक'], 'hi')).toBe('एक या अधिक विकल्प बोलें');
  });
});

describe('joinOr', () => {
  it('joins labels with commas and a final "or" per language', () => {
    expect(joinOr([], 'en')).toBe('');
    expect(joinOr(['Yes'], 'en')).toBe('Yes');
    expect(joinOr(['Yes', 'No'], 'en')).toBe('Yes or No');
    expect(joinOr(['A', 'B', 'C'], 'en')).toBe('A, B or C');
    expect(joinOr(['हाँ', 'नहीं'], 'hi')).toBe('हाँ या नहीं');
  });
});

describe('spokenQuestion', () => {
  it('reads the question then the options with English connectives', () => {
    expect(spokenQuestion('Do you save?', ['Yes', 'No'], 'en')).toBe('Do you save? Options: Yes or No.');
  });

  it('uses Hindi connectives for Hindi', () => {
    expect(spokenQuestion('क्या आप बचत करते हैं?', ['हाँ', 'नहीं'], 'hi')).toBe(
      'क्या आप बचत करते हैं? विकल्प: हाँ या नहीं।',
    );
  });

  it('skips the options part when there are none', () => {
    expect(spokenQuestion('Name?', [], 'en')).toBe('Name?');
  });
});

describe('hasVoiceFor', () => {
  const v = (language: string) => ({ language });
  it('finds a voice for the language (any region, - or _)', () => {
    expect(hasVoiceFor([v('en-US'), v('hi-IN')], 'hi')).toBe(true);
    expect(hasVoiceFor([v('hi_IN')], 'hi')).toBe(true);
    expect(hasVoiceFor([v('HI')], 'hi')).toBe(true);
  });

  it('is false when no voice matches', () => {
    expect(hasVoiceFor([v('en-US'), v('en-IN')], 'hi')).toBe(false);
    expect(hasVoiceFor([], 'en')).toBe(false);
  });
});

describe('splitTemplate', () => {
  it('splits around a placeholder wherever it sits', () => {
    expect(splitTemplate('Got it: {answer}', 'answer')).toEqual(['Got it: ', '']);
    expect(splitTemplate('{options} बोलें', 'options')).toEqual(['', ' बोलें']);
    expect(splitTemplate('No placeholder', 'x')).toEqual(['No placeholder', '']);
  });
});

describe('AI strings', () => {
  it('have the same keys in English and Hindi, all prefixed ai.', () => {
    expect(Object.keys(ai.hi).sort()).toEqual(Object.keys(ai.en).sort());
    expect(Object.keys(ai.en).every((k) => k.startsWith('ai.'))).toBe(true);
  });
});
