// Open-ended questions (type "open_text", answer value { text }) in manual and AI mode.
import * as Speech from 'expo-speech';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import Layout from '../app/_layout';
import Done from '../app/done';
import ResponseScreen from '../app/response/[id]';
import { sayHint, spokenQuestion } from '../src/components/ai/aiUi';
import { aiReducer, initialAiState } from '../src/logic/aiMachine';
import { answerLabel, isAnswered, selectedIds } from '../src/logic/visibility';
import { setCurrentSurvey, type Question } from '../src/survey/store';
import { jsonResponse, surveyor } from '../test-utils/helpers';
import { openTextQuestion, openTextQuestions } from '../test-utils/questions';

jest.mock('expo-secure-store', () => jest.requireActual('../test-utils/helpers').memorySecureStore());
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn(async () => {}) }));
jest.mock('expo-audio', () => {
  const recorder = {
    prepareToRecordAsync: jest.fn(async () => {}),
    record: jest.fn(),
    stop: jest.fn(async () => {}),
    uri: 'file:///answer.m4a',
  };
  return {
    useAudioRecorder: () => recorder,
    RecordingPresets: { HIGH_QUALITY: {} },
    requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
    setAudioModeAsync: jest.fn(async () => {}),
  };
});
jest.mock('expo-file-system', () => ({
  File: class MockFile {
    uri: string;
    constructor(mockUri: string) {
      this.uri = mockUri;
    }
    name = 'answer.m4a';
    type = 'audio/mp4';
    async bytes() {
      return new Uint8Array([1, 2, 3]);
    }
  },
}));

process.env.EXPO_PUBLIC_API_URL = 'http://api.test/api';
const fetchMock = jest.fn();
globalThis.fetch = fetchMock as unknown as typeof fetch;

type Call = { method: string; path: string; body: unknown };
let calls: Call[] = [];
let interpret: { status: number; body: unknown }[] = [];
let savedAnswers: unknown[] = [];

const heardText = (text: string | null, confidence: number, transcript = text ?? '') => ({
  status: 200,
  body: {
    transcript,
    value: text === null ? null : { text },
    confidence,
    needs_clarification: text === null,
    reason: 'test',
  },
});

const useQuestions = (questions: Question[]) =>
  setCurrentSurvey({
    survey: { id: 1, code: 'SRV-NAB1', title: 'NABARD', description: null, intro_script: null },
    version: { id: 7, version_number: 1, version_name: 'v1.0 – initial', published_at: null },
    questions,
  });

beforeEach(async () => {
  calls = [];
  interpret = [];
  savedAnswers = [];
  (Speech.speak as jest.Mock).mockClear();
  useQuestions(openTextQuestions);
  const store = jest.requireMock('expo-secure-store');
  await store.setItemAsync('survey.token', 'tok');
  await store.setItemAsync('survey.language', 'en');
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const path = url.replace(/^.*\/api/, '');
    const isForm = init.body instanceof FormData;
    const body = init.body && !isForm ? JSON.parse(String(init.body)) : init.body ?? null;
    calls.push({ method, path, body });
    if (path === '/auth/me') return jsonResponse(200, surveyor);
    if (path === '/responses/249') {
      return jsonResponse(200, {
        id: 249,
        public_id: 'R-0249',
        respondent_name: 'Ramesh Kumar',
        respondent_mobile: '9876543210',
        started_at: '2026-11-30T10:30:12Z',
        answers: savedAnswers,
      });
    }
    if (path === '/mobile/config') return jsonResponse(500, { detail: 'no config' });
    if (method === 'PUT') return jsonResponse(200, body);
    if (path === '/ai/interpret') {
      const next = interpret.shift() ?? { status: 500, body: { detail: 'no interpret queued' } };
      return jsonResponse(next.status, next.body);
    }
    return jsonResponse(500, { detail: `unmocked ${method} ${path}` });
  });
});

const render = () =>
  renderRouter({ _layout: Layout, done: Done, 'response/[id]': ResponseScreen }, { initialUrl: '/response/249' });
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const puts = () => calls.filter((c) => c.method === 'PUT');
const lastPut = () => puts().at(-1);

describe('open_text helpers', () => {
  it('treats { text } as an answer with no option ids', () => {
    expect(selectedIds({ text: 'Seeds' })).toEqual([]);
    expect(answerLabel(openTextQuestion, { text: 'Seeds' })).toBe('Seeds');
    expect(isAnswered({ 9: { text: 'Seeds' } }, 9)).toBe(true);
  });

  it('speaks only the question and asks for a spoken answer', () => {
    expect(spokenQuestion('What did you use your last loan for?', [], 'en')).toBe('What did you use your last loan for?');
    expect(sayHint('open_text', [], 'en')).toBe('Speak the answer');
    expect(sayHint('open_text', [], 'hi')).toBe('उत्तर बोलें');
  });

  it('the AI machine accepts a confident { text } value and keeps the transcript', () => {
    let s = initialAiState(9);
    s = aiReducer(s, { type: 'SKIP_READING' });
    s = aiReducer(s, { type: 'RECORDING_DONE' });
    s = aiReducer(s, {
      type: 'RESULT',
      result: { transcript: 'buffalo', value: { text: 'buffalo' }, confidence: 0.9, needs_clarification: false, reason: '' },
    });
    expect(s.answer).toMatchObject({ value: { text: 'buffalo' }, source: 'ai', transcript: 'buffalo' });
  });
});

describe('open_text in manual mode', () => {
  async function toOpenText() {
    await render();
    await screen.findByText('Q 1 of 2');
    await fireEvent.press(screen.getByLabelText('Yes'));
    await press('Next');
    await screen.findByText('Q 2 of 2');
  }

  it('shows a text box instead of options', async () => {
    await toOpenText();
    expect(screen.getByText('What did you use your last loan for?')).toBeOnTheScreen();
    expect(screen.getByPlaceholderText('Type the answer')).toBeOnTheScreen();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByText('Select one')).toBeNull();
  });

  it('an empty or blank answer counts as unanswered', async () => {
    await toOpenText();
    await press('Next');
    expect(await screen.findByRole('alert')).toHaveTextContent('Answer this question to continue');
    await fireEvent.changeText(screen.getByLabelText('Answer'), '   ');
    await press('Next');
    expect(await screen.findByRole('alert')).toHaveTextContent('Answer this question to continue');
    expect(puts().filter((c) => c.path === '/responses/249/answers/9' && c.body && (c.body as { value: unknown }).value)).toEqual([]);
  });

  it('saves the trimmed text as a manual answer and shows it on the review screen', async () => {
    await toOpenText();
    await fireEvent.changeText(screen.getByLabelText('Answer'), '  Bought a buffalo  ');
    await press('Next');
    await waitFor(() =>
      expect(lastPut()).toEqual({
        method: 'PUT',
        path: '/responses/249/answers/9',
        body: { value: { text: 'Bought a buffalo' }, source: 'manual', transcript: null, confidence: null, attempts: 0 },
      }),
    );
    expect(await screen.findByText('Bought a buffalo')).toBeOnTheScreen();
  });

  it('shows a saved text answer when the response is resumed', async () => {
    savedAnswers = [
      { question_id: 1, value: { option_id: 'q1_yes' }, source: 'manual' },
      { question_id: 9, value: { text: 'Seeds' }, source: 'ai' },
    ];
    await render();
    await screen.findByText('Q 1 of 2');
    await press('Next');
    await screen.findByText('Q 2 of 2');
    expect(screen.getByLabelText('Answer')).toHaveDisplayValue('Seeds');
  });

  it('uses Hindi for the text box', async () => {
    await jest.requireMock('expo-secure-store').setItemAsync('survey.language', 'hi');
    await render();
    await screen.findByText('प्रश्न 1/2');
    await fireEvent.press(screen.getByLabelText('Yes'));
    await fireEvent.press(screen.getByRole('button', { name: 'अगला' }));
    await screen.findByText('प्रश्न 2/2');
    expect(screen.getByPlaceholderText('उत्तर यहाँ लिखें')).toBeOnTheScreen();
    expect(screen.getByLabelText('उत्तर')).toBeOnTheScreen();
  });
});

describe('open_text in AI mode', () => {
  beforeEach(() => useQuestions([{ ...openTextQuestion, position: 1 }]));

  async function startAi() {
    await render();
    await screen.findByText('Q 1 of 1');
    await fireEvent.press(screen.getByRole('switch', { name: 'AI mode' }));
    expect(await screen.findByText('AI is speaking')).toBeOnTheScreen();
  }

  async function answerOnce() {
    await press('Skip reading');
    expect(await screen.findByText('Listening… speak your answer')).toBeOnTheScreen();
    await press('Stop');
  }

  it('reads only the question (no options)', async () => {
    await startAi();
    const [text] = (Speech.speak as jest.Mock).mock.calls.at(-1);
    expect(text).toBe('What did you use your last loan for?');
    expect(screen.queryByText('Options')).toBeNull();
  });

  it('asks the respondent to speak the answer while listening', async () => {
    await startAi();
    await press('Skip reading');
    expect(await screen.findByText('Speak the answer')).toBeOnTheScreen();
  });

  it('saves a confident transcript as an "ai" text answer and shows it', async () => {
    interpret.push(heardText('Bought a buffalo', 0.9));
    await startAi();
    await answerOnce();
    expect(await screen.findByText('Bought a buffalo')).toBeOnTheScreen();
    expect(lastPut()).toMatchObject({
      path: '/responses/249/answers/9',
      body: { value: { text: 'Bought a buffalo' }, source: 'ai', transcript: 'Bought a buffalo', confidence: 0.9, attempts: 1 },
    });
    expect((Speech.speak as jest.Mock).mock.calls.at(-1)?.[0]).toBe('Got it: Bought a buffalo');
  });

  it('after 2 unclear answers the surveyor edits the transcript and confirms it', async () => {
    interpret.push(heardText('seeds maybe', 0.4), heardText(null, 0.1, ''));
    await startAi();
    await answerOnce();
    await screen.findByText('Sorry, I didn’t catch that. Asking again (attempt 2 of 2)');
    await answerOnce();

    expect(await screen.findByText('Please confirm the answer')).toBeOnTheScreen();
    const input = screen.getByLabelText('Answer');
    expect(input).toHaveDisplayValue('seeds maybe');
    await fireEvent.changeText(input, '  ');
    expect(screen.getByRole('button', { name: 'Confirm & Next' })).toBeDisabled();
    await fireEvent.changeText(input, ' Seeds and fertiliser ');
    await press('Confirm & Next');

    expect(lastPut()).toMatchObject({
      path: '/responses/249/answers/9',
      body: { value: { text: 'Seeds and fertiliser' }, source: 'ai_confirmed', transcript: 'seeds maybe', attempts: 2 },
    });
  });

  it('uses Hindi for the spoken-answer hint', async () => {
    await jest.requireMock('expo-secure-store').setItemAsync('survey.language', 'hi');
    await render();
    await screen.findByText('प्रश्न 1/1');
    await fireEvent.press(screen.getByRole('switch', { name: 'AI मोड' }));
    await screen.findByText('AI बोल रहा है');
    await fireEvent.press(screen.getByRole('button', { name: 'पढ़ना छोड़ें' }));
    expect(await screen.findByText('उत्तर बोलें')).toBeOnTheScreen();
  });
});
