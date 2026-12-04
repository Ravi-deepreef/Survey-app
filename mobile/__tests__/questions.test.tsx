import { fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';

import Layout from '../app/_layout';
import Done from '../app/done';
import Home from '../app/index';
import Login from '../app/login';
import Respondent from '../app/respondent';
import ResponseScreen from '../app/response/[id]';
import { setCurrentSurvey } from '../src/survey/store';
import { jsonResponse, surveyor } from '../test-utils/helpers';
import { sampleQuestions } from '../test-utils/questions';

jest.mock('expo-secure-store', () => jest.requireActual('../test-utils/helpers').memorySecureStore());

process.env.EXPO_PUBLIC_API_URL = 'http://api.test/api';

const fetchMock = jest.fn();
globalThis.fetch = fetchMock as unknown as typeof fetch;

const routes = {
  _layout: Layout,
  index: Home,
  login: Login,
  respondent: Respondent,
  done: Done,
  'response/[id]': ResponseScreen,
};

const started = {
  id: 249,
  public_id: 'R-0249',
  respondent_name: 'Ramesh Kumar',
  respondent_mobile: '9876543210',
  status: 'in_progress',
  started_at: '2026-11-30T10:30:12Z',
  answers: [] as unknown[],
};

type Call = { method: string; path: string; body: unknown };
let calls: Call[] = [];
let submitStatus = 200;

beforeEach(async () => {
  calls = [];
  submitStatus = 200;
  setCurrentSurvey({
    survey: { id: 1, code: 'SRV-NAB1', title: 'NABARD – Financial Knowledge', description: null, intro_script: null },
    version: { id: 7, version_number: 1, version_name: 'v1.0 – initial', published_at: null },
    questions: sampleQuestions,
  });
  const SecureStore = jest.requireMock('expo-secure-store');
  await SecureStore.setItemAsync('survey.token', 'tok');
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const path = url.replace(/^.*\/api/, '');
    const body = init.body ? JSON.parse(String(init.body)) : null;
    calls.push({ method, path, body });
    if (path === '/auth/me') return jsonResponse(200, surveyor);
    if (method === 'GET' && path === '/responses/249') return jsonResponse(200, started);
    if (method === 'PUT' && path.startsWith('/responses/249/answers/')) {
      return jsonResponse(200, { question_id: Number(path.split('/').pop()), ...body });
    }
    if (method === 'POST' && path === '/responses/249/submit') {
      return submitStatus === 200
        ? jsonResponse(200, {
            id: 249,
            public_id: 'R-0249',
            status: 'submitted',
            started_at: started.started_at,
            submitted_at: '2026-11-30T10:36:24Z',
            duration_seconds: 372,
            answers_count: 2,
          })
        : jsonResponse(422, { detail: 'Missing required answers: Q4' });
    }
    if (path === '/mobile/stats/today') return jsonResponse(200, { responses_today: 7 });
    return jsonResponse(500, { detail: `unmocked ${method} ${path}` });
  });
});

const open = async () => {
  await renderRouter(routes, { initialUrl: '/response/249' });
  return screen.findByText('Q 1 of 4');
};
const choose = (label: string) => fireEvent.press(screen.getByLabelText(label));
const next = () => fireEvent.press(screen.getByRole('button', { name: 'Next' }));
const puts = () => calls.filter((c) => c.method === 'PUT');

describe('question engine (M3)', () => {
  it('shows one question with progress and section', async () => {
    await open();
    expect(screen.getByText('Exposed to financial awareness sessions?')).toBeOnTheScreen();
    expect(screen.getByText('Financial awareness')).toBeOnTheScreen();
  });

  it('required blocks Next', async () => {
    await open();
    await next();
    expect(await screen.findByRole('alert')).toHaveTextContent('Answer this question to continue');
    expect(screen.getByText('Q 1 of 4')).toBeOnTheScreen();
  });

  it('saves the answer on change (PUT, manual source)', async () => {
    await open();
    await choose('Yes');
    expect(puts().at(-1)).toEqual({
      method: 'PUT',
      path: '/responses/249/answers/1',
      body: { value: { option_id: 'q1_yes' }, source: 'manual', transcript: null, confidence: null, attempts: 0 },
    });
  });

  it('Next skips hidden questions', async () => {
    await open();
    await choose('No');
    await next();
    expect(await screen.findByText('Q 4 of 4')).toBeOnTheScreen();
    expect(screen.getByText('Was any loan taken in kind?')).toBeOnTheScreen();
  });

  it('shows the "Shown because" chip on dependent questions', async () => {
    await open();
    await choose('Yes');
    await next();
    expect(await screen.findByText('Q 2 of 4')).toBeOnTheScreen();
    expect(screen.getByText('Shown because Q1 = Yes')).toBeOnTheScreen();
    expect(screen.getByText('Select all that apply')).toBeOnTheScreen();
  });

  it('clears answers of questions that become hidden', async () => {
    await open();
    await choose('Yes');
    await next();
    await screen.findByText('Q 2 of 4');
    await choose('NGOs');
    expect(puts().at(-1)?.body).toMatchObject({ value: { option_ids: ['q2_ngo'] } });

    await fireEvent.press(screen.getByRole('button', { name: 'Previous' }));
    await screen.findByText('Q 1 of 4');
    await choose('No');
    const cleared = puts().filter((c) => (c.body as { value: unknown }).value === null).map((c) => c.path);
    expect(cleared).toEqual(['/responses/249/answers/2']);
  });

  it('drawer lists statuses and jumps to a question', async () => {
    await open();
    await choose('No');
    await fireEvent.press(screen.getByRole('button', { name: 'Open question list' }));
    const drawer = await screen.findByTestId('question-drawer');
    expect(within(drawer).getByText('1 of 2 answered')).toBeOnTheScreen();
    expect(within(drawer).getAllByText('Skipped – condition not met (Q1 = No)').length).toBeGreaterThan(0);
    await fireEvent.press(within(drawer).getByRole('button', { name: /Question 4/ }));
    expect(await screen.findByText('Q 4 of 4')).toBeOnTheScreen();
  });

  it('review → submit → success with response id and today count', async () => {
    await open();
    await choose('No');
    await next();
    await screen.findByText('Q 4 of 4');
    await choose('Yes');
    await next();

    expect(await screen.findByText('Review answers')).toBeOnTheScreen();
    expect(screen.getByText('2 answered')).toBeOnTheScreen();
    expect(screen.getByText('2 skipped')).toBeOnTheScreen();
    expect(screen.getAllByText('Manual')).toHaveLength(2);
    expect(screen.getAllByText('Skipped – Q1 = No')).toHaveLength(2);
    await fireEvent.press(screen.getByRole('button', { name: 'Submit response' }));

    expect(await screen.findByText('Response submitted')).toBeOnTheScreen();
    expect(screen.getByText('R-0249')).toBeOnTheScreen();
    expect(screen.getByText('6m 12s')).toBeOnTheScreen();
    expect(screen.getByText('0 of 2')).toBeOnTheScreen();
    expect(await screen.findByText(/Today: 7 responses collected/)).toBeOnTheScreen();
    expect(screen).toHavePathname('/done');
  });

  it('shows the submit error from the API', async () => {
    submitStatus = 422;
    await open();
    await choose('No');
    await next();
    await choose('Yes');
    await next();
    await fireEvent.press(await screen.findByRole('button', { name: 'Submit response' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Missing required answers: Q4');
  });
});
