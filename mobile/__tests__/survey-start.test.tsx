import * as SecureStore from 'expo-secure-store';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import Layout from '../app/_layout';
import Home from '../app/index';
import Login from '../app/login';
import Respondent from '../app/respondent';
import ResponseScreen from '../app/response/[id]';
import { respondentSchema } from '../src/survey/respondent';
import { getCurrentResponse, getCurrentSurvey } from '../src/survey/store';
import { jsonResponse, surveyor } from '../test-utils/helpers';

jest.mock('expo-secure-store', () => jest.requireActual('../test-utils/helpers').memorySecureStore());

const fetchMock = jest.fn();
globalThis.fetch = fetchMock as unknown as typeof fetch;

const routes = {
  _layout: Layout,
  index: Home,
  login: Login,
  respondent: Respondent,
  'response/[id]': ResponseScreen,
};

const listItem = {
  id: 1,
  code: 'SRV-NAB1',
  title: 'NABARD – Financial Knowledge (Section XIII)',
  version_id: 7,
  version_name: 'v1.0 – initial',
  question_count: 8,
};

const loaded = {
  survey: {
    id: 1,
    code: 'SRV-NAB1',
    title: listItem.title,
    description: null,
    intro_script: 'Namaste. I am a surveyor.',
  },
  version: { id: 7, version_number: 1, version_name: 'v1.0 – initial', published_at: null },
  questions: [
    {
      id: 1,
      position: 1,
      text: 'Q1?',
      type: 'single_choice',
      required: true,
      options: [
        { id: 'q1_yes', label: 'Yes' },
        { id: 'q1_no', label: 'No' },
      ],
      condition: null,
      help_text: null,
      section: null,
      correct_option_id: null,
    },
  ],
};

type Route = { method: string; path: string; status: number; body: unknown };
let routesMock: Route[] = [];

function serve(method: string, path: string, status: number, body: unknown) {
  routesMock.push({ method, path, status, body });
}

beforeEach(async () => {
  routesMock = [];
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string, init: RequestInit) => {
    const path = url.replace('http://api.test/api', '');
    const hit = routesMock.find((r) => r.method === (init.method ?? 'GET') && r.path === path);
    return hit ? jsonResponse(hit.status, hit.body) : jsonResponse(500, { detail: 'unmocked' });
  });
  process.env.EXPO_PUBLIC_API_URL = 'http://api.test/api';
  await SecureStore.setItemAsync('survey.token', 'tok');
  // Language already chosen on this device (see language.test.tsx for the first-run flow).
  await SecureStore.setItemAsync('survey.language', 'en');
  serve('GET', '/auth/me', 200, surveyor);
  serve('GET', '/mobile/surveys?lang=en', 200, [listItem]);
});

async function openSelectSurvey() {
  await renderRouter(routes, { initialUrl: '/' });
  expect(await screen.findByText('Choose a survey to start')).toBeOnTheScreen();
}

async function enterCode(code: string) {
  await fireEvent.changeText(screen.getByLabelText('Survey code'), code);
  await fireEvent.press(screen.getByRole('button', { name: /continue/i }));
}

function callsTo(method: string, path: string) {
  return fetchMock.mock.calls.filter(
    ([url, init]) => url === `http://api.test/api${path}` && (init.method ?? 'GET') === method,
  );
}

describe('mobile number regex', () => {
  const check = (m: string) =>
    respondentSchema.safeParse({ name: 'Ramesh', mobile: m, consent: true }).success;

  it('accepts Indian 10-digit numbers starting 6-9', () => {
    expect(check('9876543210')).toBe(true);
    expect(check('6000000000')).toBe(true);
  });

  it('rejects wrong length, bad first digit and non-digits', () => {
    expect(check('987654321')).toBe(false);
    expect(check('98765432101')).toBe(false);
    expect(check('5876543210')).toBe(false);
    expect(check('98765abcde')).toBe(false);
  });
});

describe('select survey (M02)', () => {
  it('lists assigned surveys', async () => {
    await openSelectSurvey();
    expect(await screen.findByText(listItem.title)).toBeOnTheScreen();
    expect(screen.getByText('v1.0 – initial')).toBeOnTheScreen();
  });

  it('shows "code not found" for an unknown code', async () => {
    serve('GET', '/mobile/surveys/by-code/SRV-XXXX?lang=en', 404, { detail: 'Survey not found' });
    await openSelectSurvey();
    await enterCode('srv-xxxx');
    expect(await screen.findByRole('alert')).toHaveTextContent(/Survey code not found/);
    expect(screen).toHavePathname('/');
  });

  it('picking a survey from the list opens respondent details', async () => {
    serve('GET', '/mobile/surveys/by-code/SRV-NAB1?lang=en', 200, loaded);
    await openSelectSurvey();
    await fireEvent.press(await screen.findByText(listItem.title));
    await fireEvent.press(screen.getByRole('button', { name: /start with SRV-NAB1/i }));
    expect(await screen.findByText('Respondent name')).toBeOnTheScreen();
    expect(screen).toHavePathname('/respondent');
  });
});

describe('respondent details (M03)', () => {
  async function openRespondent() {
    serve('GET', '/mobile/surveys/by-code/SRV-NAB1?lang=en', 200, loaded);
    await openSelectSurvey();
    await enterCode('SRV-NAB1');
    expect(await screen.findByText('Respondent name')).toBeOnTheScreen();
  }

  async function fill(name: string, mobile: string, consent: boolean) {
    await fireEvent.changeText(screen.getByLabelText('Respondent name'), name);
    await fireEvent.changeText(screen.getByLabelText('Mobile number'), mobile);
    if (consent) await fireEvent.press(screen.getByRole('checkbox'));
    await fireEvent.press(screen.getByRole('button', { name: /proceed/i }));
  }

  it('shows the survey title and version name to confirm', async () => {
    await openRespondent();
    expect(screen.getByText(listItem.title)).toBeOnTheScreen();
    expect(screen.getByText('v1.0 – initial')).toBeOnTheScreen();
    expect(screen.getByText('Namaste. I am a surveyor.')).toBeOnTheScreen();
  });

  it('requires a name and a valid mobile number', async () => {
    await openRespondent();
    await fill('', '12345', true);
    expect(await screen.findByText("Enter the respondent's name")).toBeOnTheScreen();
    expect(screen.getByText('Enter a valid 10-digit mobile number')).toBeOnTheScreen();
    expect(callsTo('POST', '/responses')).toHaveLength(0);
  });

  it('requires consent', async () => {
    await openRespondent();
    await fill('Ramesh Kumar', '9876543210', false);
    expect(await screen.findByText('Respondent must agree to take part')).toBeOnTheScreen();
    expect(callsTo('POST', '/responses')).toHaveLength(0);
  });

  it('creates the response and opens the question screen', async () => {
    const started = {
      id: 249,
      public_id: 'R-0249',
      status: 'in_progress',
      respondent_name: 'Ramesh Kumar',
      respondent_mobile: '9876543210',
      started_at: '2026-11-30T10:30:12Z',
      answers: [],
    };
    serve('POST', '/responses', 201, started);
    serve('GET', '/responses/249', 200, started);
    await openRespondent();
    await fill('Ramesh Kumar', '9876543210', true);

    expect(await screen.findByText('Q 1 of 1')).toBeOnTheScreen();
    expect(getCurrentResponse()?.public_id).toBe('R-0249');
    expect(screen).toHavePathname('/response/249');
    const [[, init]] = callsTo('POST', '/responses');
    expect(JSON.parse(init.body)).toEqual({
      version_id: 7,
      respondent_name: 'Ramesh Kumar',
      respondent_mobile: '9876543210',
      consent: true,
    });
    expect(getCurrentSurvey()?.questions).toHaveLength(1);
  });
});
