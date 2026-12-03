import * as Speech from 'expo-speech';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import Layout from '../app/_layout';
import Done from '../app/done';
import ResponseScreen from '../app/response/[id]';
import { setCurrentSurvey } from '../src/survey/store';
import { jsonResponse, surveyor } from '../test-utils/helpers';
import { sampleQuestions } from '../test-utils/questions';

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

// expo/fetch only accepts string / Blob / objects with bytes() in FormData. The real
// expo-file-system File implements bytes(); a plain {uri,name,type} object throws
// "Unsupported FormDataPart implementation" on the device.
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

const appendSpy = jest.spyOn(FormData.prototype, 'append');

type Call = { method: string; path: string; body: unknown };
let calls: Call[] = [];
let interpret: { status: number; body: unknown }[] = [];
let config: { status: number; body: unknown } = { status: 500, body: { detail: 'no config' } };

const heard = (option_id: string | null, confidence: number, transcript = 'haan') => ({
  status: 200,
  body: {
    transcript,
    value: option_id ? { option_id } : null,
    confidence,
    needs_clarification: option_id === null,
    reason: 'test',
  },
});

beforeEach(async () => {
  calls = [];
  interpret = [];
  config = { status: 500, body: { detail: 'no config' } };
  (Speech.speak as jest.Mock).mockClear();
  setCurrentSurvey({
    survey: { id: 1, code: 'SRV-NAB1', title: 'NABARD', description: null, intro_script: null },
    version: { id: 7, version_number: 1, version_name: 'v1.0 – initial', published_at: null },
    questions: sampleQuestions,
  });
  await jest.requireMock('expo-secure-store').setItemAsync('survey.token', 'tok');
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
        answers: [],
      });
    }
    if (path === '/mobile/config') return jsonResponse(config.status, config.body);
    if (method === 'PUT') return jsonResponse(200, body);
    if (path === '/ai/interpret') {
      const next = interpret.shift() ?? { status: 500, body: { detail: 'no interpret queued' } };
      return jsonResponse(next.status, next.body);
    }
    return jsonResponse(500, { detail: `unmocked ${method} ${path}` });
  });
});

// M10 banner
const REASK = 'Sorry, I didn’t catch that. Asking again (attempt 2 of 2)';

const lastPut = () => calls.filter((c) => c.method === 'PUT').at(-1);
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

async function startAi() {
  await renderRouter({ _layout: Layout, done: Done, 'response/[id]': ResponseScreen }, { initialUrl: '/response/249' });
  await screen.findByText('Q 1 of 4');
  await fireEvent.press(screen.getByRole('switch', { name: 'AI mode' }));
  expect(await screen.findByText('AI is speaking')).toBeOnTheScreen();
}

/** Skip reading → listening → Stop → /ai/interpret. */
async function answerOnce() {
  await press('Skip reading');
  expect(await screen.findByText('Listening… speak your answer')).toBeOnTheScreen();
  await press('Stop');
}

describe('AI mode (M4)', () => {
  it('reads the question and options aloud', async () => {
    await startAi();
    const [text] = (Speech.speak as jest.Mock).mock.calls.at(-1);
    expect(text).toContain('Exposed to financial awareness sessions?');
    expect(text).toContain('Yes');
    expect(text).toContain('No');
  });

  it('speaks English with the Indian English voice and sends language=en', async () => {
    interpret.push(heard('q1_no', 0.94, 'nahi'));
    await startAi();
    const [text, options] = (Speech.speak as jest.Mock).mock.calls.at(-1);
    expect(options.language).toBe('en-IN');
    expect(text).toContain('Options:');
    await answerOnce();
    await screen.findByText('Got it: No');
    expect(appendSpy.mock.calls.filter(([name]) => name === 'language').at(-1)?.[1]).toBe('en');
    expect((Speech.speak as jest.Mock).mock.calls.at(-1)).toEqual([
      'Got it: No',
      expect.objectContaining({ language: 'en-IN' }),
    ]);
  });

  it('goes to listening when speech finishes', async () => {
    await startAi();
    const [, options] = (Speech.speak as jest.Mock).mock.calls.at(-1);
    options.onDone();
    expect(await screen.findByText('Listening… speak your answer')).toBeOnTheScreen();
  });

  it('accepts a confident answer, saves it as "ai" and moves on', async () => {
    interpret.push(heard('q1_no', 0.94, 'nahi'));
    await startAi();
    await answerOnce();

    expect(await screen.findByText('Got it: No')).toBeOnTheScreen();
    expect(calls.find((c) => c.path === '/ai/interpret')?.body).toBeInstanceOf(FormData);
    const appended = appendSpy.mock.calls.find(([name]) => name === 'audio');
    const { File } = jest.requireMock('expo-file-system');
    expect(appended?.[1]).toBeInstanceOf(File);
    expect((appended?.[1] as unknown as { uri: string }).uri).toBe('file:///answer.m4a');
    expect(typeof (appended?.[1] as unknown as { bytes: unknown }).bytes).toBe('function');
    expect(lastPut()).toMatchObject({
      path: '/responses/249/answers/1',
      body: { value: { option_id: 'q1_no' }, source: 'ai', transcript: 'nahi', confidence: 0.94, attempts: 1 },
    });
    // No → Q2 and Q3 hidden, so it advances to Q4
    expect(await screen.findByText('Q 4 of 4', {}, { timeout: 3000 })).toBeOnTheScreen();
  });

  it('re-asks once, then asks the surveyor to confirm after 2 unclear answers', async () => {
    interpret.push(heard('q1_yes', 0.4, 'shayad haan'), heard(null, 0.2, 'pata nahi'));
    await startAi();
    await answerOnce();
    expect(await screen.findByText(REASK)).toBeOnTheScreen();
    await answerOnce();

    expect(await screen.findByText('Please confirm the answer')).toBeOnTheScreen();
    expect(screen.getByText('“shayad haan”')).toBeOnTheScreen();
    expect(screen.getByText('“pata nahi”')).toBeOnTheScreen();
    // best guess pre-selected
    expect(screen.getByRole('radio', { name: 'Yes' })).toBeChecked();
    await press('Confirm & Next');

    expect(lastPut()).toMatchObject({
      body: { value: { option_id: 'q1_yes' }, source: 'ai_confirmed', confidence: 0.4, attempts: 2 },
    });
    expect(await screen.findByText('Q 2 of 4', {}, { timeout: 3000 })).toBeOnTheScreen();
  });

  it('counts an AI error as an attempt', async () => {
    interpret.push({ status: 502, body: { detail: 'AI service unavailable, answer manually' } });
    await startAi();
    await answerOnce();
    expect(await screen.findByText(REASK)).toBeOnTheScreen();
    expect(screen.getByText('AI service unavailable, answer manually')).toBeOnTheScreen();
  });

  it('Undo clears the captured answer and asks again', async () => {
    interpret.push(heard('q1_yes', 0.9));
    await startAi();
    await answerOnce();
    await screen.findByText('Got it: Yes');
    await press('Undo');
    expect(lastPut()).toMatchObject({ path: '/responses/249/answers/1', body: { value: null } });
    expect(await screen.findByText('AI is speaking')).toBeOnTheScreen();
    expect(screen.getByText('Q 1 of 4')).toBeOnTheScreen();
  });

  it('Ask again on the confirm sheet starts over', async () => {
    interpret.push(heard(null, 0.1), heard(null, 0.1));
    await startAi();
    await answerOnce();
    await screen.findByText(REASK);
    await answerOnce();
    await screen.findByText('Please confirm the answer');
    await press('Ask again');
    expect(await screen.findByText('AI is speaking')).toBeOnTheScreen();
  });

  it('uses the confidence threshold from /mobile/config', async () => {
    config = { status: 200, body: { confidence_threshold: 0.95, max_attempts: 2 } };
    interpret.push(heard('q1_no', 0.94));
    await startAi();
    await answerOnce();
    expect(await screen.findByText(REASK)).toBeOnTheScreen();
  });

  it('Switch to manual turns AI off and shows the options', async () => {
    await startAi();
    await press('Switch to manual');
    expect(screen.getByRole('switch', { name: 'AI mode' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Yes' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Next' })).toBeOnTheScreen();
  });
});
