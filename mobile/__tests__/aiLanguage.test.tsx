// AI mode in the surveyor's language: Hindi UI text, Hindi voice, language sent to /ai/interpret.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Speech from 'expo-speech';

import { AiQuestion } from '../src/components/AiQuestion';
import { resetVoiceHint, shouldShowVoiceHint } from '../src/components/ai/voiceHint';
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
const { api } = jest.requireMock('../src/api/client') as { api: jest.Mock };
const appendSpy = jest.spyOn(FormData.prototype, 'append');
const speak = Speech.speak as jest.Mock;
const voices = Speech.getAvailableVoicesAsync as jest.Mock;

const HINDI_VOICE = { language: 'hi-IN', identifier: 'hi', name: 'hi', quality: 'Default' };

// The backend returns Hindi question text and labels for ?lang=hi.
const hindiQ: Question = {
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

const noop = () => {};

async function renderIn(lang: 'en' | 'hi') {
  await jest.requireMock('expo-secure-store').setItemAsync('survey.language', lang);
  await render(
    <I18nProvider>
      <AiQuestion question={hindiQ} onSave={noop} onClear={noop} onAdvance={noop} onManual={noop} />
    </I18nProvider>,
  );
}

beforeEach(() => {
  api.mockReset();
  speak.mockClear();
  appendSpy.mockClear();
  voices.mockReset();
  voices.mockResolvedValue([HINDI_VOICE]);
  resetVoiceHint();
});

describe('AI mode in Hindi', () => {
  it('shows Hindi UI and reads the question with the Hindi voice and Hindi connectives', async () => {
    await renderIn('hi');
    expect(await screen.findByText('AI बोल रहा है')).toBeOnTheScreen();
    expect(screen.getByText('प्रश्न 1')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'पढ़ना छोड़ें' })).toBeOnTheScreen();
    await waitFor(() => expect(speak.mock.calls.at(-1)?.[1]?.language).toBe('hi-IN'));
    expect(speak.mock.calls.at(-1)[0]).toBe(`${hindiQ.text} विकल्प: हाँ या नहीं।`);
  });

  it('sends language=hi with the audio and confirms the answer in Hindi', async () => {
    api.mockResolvedValueOnce({
      transcript: 'नहीं',
      value: { option_id: 'q1_no' },
      confidence: 0.94,
      needs_clarification: false,
      reason: 'test',
    });
    await renderIn('hi');
    await fireEvent.press(await screen.findByRole('button', { name: 'पढ़ना छोड़ें' }));
    expect(await screen.findByText('सुन रहे हैं… अपना जवाब बोलें')).toBeOnTheScreen();
    expect(screen.getByLabelText('हाँ या नहीं बोलें')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'रोकें' }));

    expect(await screen.findByText('जवाब मिला: नहीं')).toBeOnTheScreen();
    expect(screen.getByText('“नहीं”')).toBeOnTheScreen();
    expect(screen.getByText('94% विश्वास')).toBeOnTheScreen();
    expect(appendSpy.mock.calls.find(([name]) => name === 'language')?.[1]).toBe('hi');
    expect(speak.mock.calls.at(-1)).toEqual(['ठीक है: नहीं', expect.objectContaining({ language: 'hi-IN' })]);
  });

  it('re-asks in Hindi', async () => {
    api.mockResolvedValueOnce({ transcript: 'शायद', value: null, confidence: 0.2, needs_clarification: true, reason: 't' });
    await renderIn('hi');
    await fireEvent.press(await screen.findByRole('button', { name: 'पढ़ना छोड़ें' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'रोकें' }));
    expect(
      await screen.findByText('माफ़ कीजिए, मैं समझ नहीं पाया। फिर से पूछ रहे हैं (प्रयास 2 / 2)'),
    ).toBeOnTheScreen();
    expect(screen.getByText('सुना: “शायद”')).toBeOnTheScreen();
    expect(speak.mock.calls.at(-1)[0]).toMatch(/^माफ़ कीजिए, क्या आप दोहरा सकते हैं\? /);
    expect(speak.mock.calls.at(-1)[1].language).toBe('hi-IN');
  });

  it('sends language=en in English', async () => {
    api.mockResolvedValueOnce({
      transcript: 'no',
      value: { option_id: 'q1_no' },
      confidence: 0.9,
      needs_clarification: false,
      reason: 't',
    });
    await renderIn('en');
    await fireEvent.press(await screen.findByRole('button', { name: 'Skip reading' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Stop' }));
    expect(await screen.findByText('Got it: नहीं')).toBeOnTheScreen();
    expect(appendSpy.mock.calls.find(([name]) => name === 'language')?.[1]).toBe('en');
    expect(speak.mock.calls.at(-1)[1].language).toBe('en-IN');
  });
});

describe('missing Hindi voice', () => {
  const HINT = 'इस फ़ोन में हिंदी आवाज़ इंस्टॉल नहीं है। प्रश्न किसी दूसरी आवाज़ में पढ़े जा सकते हैं।';

  it('shows a one-time hint but still speaks', async () => {
    voices.mockResolvedValue([{ language: 'en-US', identifier: 'en', name: 'en', quality: 'Default' }]);
    await renderIn('hi');
    expect(await screen.findByText(HINT)).toBeOnTheScreen();
    expect(speak).toHaveBeenCalled();
    expect(speak.mock.calls.at(-1)[1].language).toBe('hi-IN');
  });

  it('decides to show the hint only once per session', async () => {
    voices.mockResolvedValue([]);
    await expect(shouldShowVoiceHint('hi')).resolves.toBe(true);
    await expect(shouldShowVoiceHint('hi')).resolves.toBe(false);
  });

  it('never shows the hint when voices cannot be listed', async () => {
    voices.mockRejectedValue(new Error('not supported'));
    await expect(shouldShowVoiceHint('hi')).resolves.toBe(false);
  });

  it('shows no hint when a Hindi voice exists', async () => {
    await renderIn('hi');
    await screen.findByText('AI बोल रहा है');
    await waitFor(() => expect(voices).toHaveBeenCalled());
    expect(screen.queryByText(HINT)).toBeNull();
  });

  it('does not check voices in English', async () => {
    await renderIn('en');
    await screen.findByText('AI is speaking');
    expect(voices).not.toHaveBeenCalled();
  });
});
