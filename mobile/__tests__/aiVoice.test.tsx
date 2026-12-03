// AI mode pins ONE Hindi voice for every sentence. Without an explicit voice, Android picks
// one per utterance, so the first questions can come out in a fallback voice that does not
// speak Hindi clearly while later ones use the proper Hindi voice.
import { render, screen, waitFor } from '@testing-library/react-native';
import * as Speech from 'expo-speech';

import { AiQuestion } from '../src/components/AiQuestion';
import { pickVoice, resetVoiceCache, voiceFor } from '../src/components/ai/voice';
import { resetVoiceHint } from '../src/components/ai/voiceHint';
import { I18nProvider } from '../src/i18n';
import type { Question } from '../src/survey/store';

jest.mock('expo-secure-store', () => jest.requireActual('../test-utils/helpers').memorySecureStore());
jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(async () => {}),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('expo-file-system', () => ({ File: class {} }));
jest.mock('../src/api/client', () => ({ api: jest.fn() }));
const speak = Speech.speak as jest.Mock;
const voices = Speech.getAvailableVoicesAsync as jest.Mock;

const v = (identifier: string, language: string, quality = 'Default') => ({ identifier, name: identifier, language, quality });

const q: Question = {
  id: 1,
  position: 1,
  text: 'क्या आप वित्तीय जागरूकता सत्रों में शामिल हुए?',
  type: 'single_choice',
  required: true,
  options: [
    { id: 'q1_yes', label: 'हाँ' },
    { id: 'q1_no', label: 'नहीं' },
  ],
  condition: null,
  help_text: null,
  section: null,
  correct_option_id: null,
};

async function renderIn(lang: 'en' | 'hi') {
  await jest.requireMock('expo-secure-store').setItemAsync('survey.language', lang);
  const noop = () => {};
  await render(
    <I18nProvider>
      <AiQuestion question={q} onSave={noop} onClear={noop} onAdvance={noop} onManual={noop} />
    </I18nProvider>,
  );
}

beforeEach(() => {
  speak.mockClear();
  voices.mockReset();
  voices.mockResolvedValue([]);
  resetVoiceCache();
  resetVoiceHint();
});

describe('pickVoice', () => {
  it('returns undefined when the phone has no voice for the language', () => {
    expect(pickVoice([v('en-us-x-sfg-local', 'en-US')], 'hi')).toBeUndefined();
  });

  it('prefers an on-device (local) hi-IN voice over a network one', () => {
    const list = [v('hi-in-x-hie-network', 'hi-IN'), v('hi-in-x-hia-local', 'hi-IN'), v('en-in-x-ena-local', 'en-IN')];
    expect(pickVoice(list, 'hi')).toBe('hi-in-x-hia-local');
  });

  it('prefers an enhanced voice, then the exact hi-IN locale', () => {
    expect(pickVoice([v('hi-in-x-a-local', 'hi-IN'), v('hi-in-x-b-local', 'hi-IN', 'Enhanced')], 'hi')).toBe(
      'hi-in-x-b-local',
    );
    expect(pickVoice([v('hi-x-local', 'hi'), v('hi-in-x-c-local', 'hi_IN')], 'hi')).toBe('hi-in-x-c-local');
  });

  it('is stable: the same list always gives the same voice', () => {
    const list = [v('hi-in-x-hid-local', 'hi-IN'), v('hi-in-x-hia-local', 'hi-IN')];
    expect(pickVoice(list, 'hi')).toBe('hi-in-x-hia-local');
    expect(pickVoice([...list].reverse(), 'hi')).toBe('hi-in-x-hia-local');
  });
});

describe('voiceFor', () => {
  it('lists voices once and reuses the choice', async () => {
    voices.mockResolvedValue([v('hi-in-x-hia-local', 'hi-IN')]);
    await expect(voiceFor('hi')).resolves.toBe('hi-in-x-hia-local');
    await expect(voiceFor('hi')).resolves.toBe('hi-in-x-hia-local');
    expect(voices).toHaveBeenCalledTimes(1);
  });

  it('falls back to no pinned voice when voices cannot be listed, and retries later', async () => {
    voices.mockRejectedValueOnce(new Error('not ready'));
    await expect(voiceFor('hi')).resolves.toBeUndefined();
    voices.mockResolvedValue([v('hi-in-x-hia-local', 'hi-IN')]);
    await expect(voiceFor('hi')).resolves.toBe('hi-in-x-hia-local');
  });

  it('never pins a voice in English', async () => {
    await expect(voiceFor('en')).resolves.toBeUndefined();
    expect(voices).not.toHaveBeenCalled();
  });
});

describe('AI mode speaks every Hindi sentence with the same pinned voice', () => {
  it('uses the chosen Hindi voice for the very first question', async () => {
    voices.mockResolvedValue([v('hi-in-x-hie-network', 'hi-IN'), v('hi-in-x-hia-local', 'hi-IN')]);
    await renderIn('hi');
    await waitFor(() => expect(speak).toHaveBeenCalled());
    expect(speak.mock.calls[0][1]).toEqual(expect.objectContaining({ language: 'hi-IN', voice: 'hi-in-x-hia-local' }));
  });

  it('still speaks (no pinned voice) when the phone has no Hindi voice', async () => {
    voices.mockResolvedValue([v('en-us-x-sfg-local', 'en-US')]);
    await renderIn('hi');
    await waitFor(() => expect(speak).toHaveBeenCalled());
    expect(speak.mock.calls[0][1].language).toBe('hi-IN');
    expect(speak.mock.calls[0][1].voice).toBeUndefined();
  });

  it('does not pin a voice in English', async () => {
    await renderIn('en');
    await screen.findByText('AI is speaking');
    await waitFor(() => expect(speak).toHaveBeenCalled());
    expect(speak.mock.calls[0][1].voice).toBeUndefined();
  });
});
