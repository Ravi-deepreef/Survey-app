import * as SecureStore from 'expo-secure-store';
import { fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';

import Layout from '../app/_layout';
import Done from '../app/done';
import Home from '../app/index';
import Login from '../app/login';
import Respondent from '../app/respondent';
import ResponseScreen from '../app/response/[id]';
import { getCurrentSurvey, setCurrentSurvey } from '../src/survey/store';
import { jsonResponse, surveyor } from '../test-utils/helpers';
import { sampleQuestions } from '../test-utils/questions';

jest.mock('expo-secure-store', () => jest.requireActual('../test-utils/helpers').memorySecureStore());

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

const hindiSurvey = {
  lang: 'hi',
  translation_error: null,
  survey: {
    id: 1,
    code: 'SRV-NAB1',
    title: 'नाबार्ड – वित्तीय ज्ञान',
    description: null,
    intro_script: 'नमस्ते। मैं एक सर्वेयर हूँ।',
  },
  version: { id: 7, version_number: 1, version_name: 'v1.0 – initial', published_at: null },
  questions: sampleQuestions,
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

let byCode: unknown = hindiSurvey;
const urls = () => fetchMock.mock.calls.map(([url]) => String(url).replace('http://api.test/api', ''));

beforeEach(async () => {
  byCode = hindiSurvey;
  setCurrentSurvey(null);
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string, init: RequestInit = {}) => {
    const path = url.replace('http://api.test/api', '');
    const method = init.method ?? 'GET';
    if (path === '/auth/me') return jsonResponse(200, surveyor);
    if (path.startsWith('/mobile/surveys/by-code/')) return jsonResponse(200, byCode);
    if (path.startsWith('/mobile/surveys')) {
      return jsonResponse(200, [
        { id: 1, code: 'SRV-NAB1', title: hindiSurvey.survey.title, version_id: 7, version_name: 'v1.0', question_count: 4 },
      ]);
    }
    if (path === '/mobile/config') return jsonResponse(200, { confidence_threshold: 0.7 });
    if (method === 'GET' && path === '/responses/249') return jsonResponse(200, started);
    if (method === 'PUT') return jsonResponse(200, {});
    return jsonResponse(500, { detail: 'unmocked' });
  });
  process.env.EXPO_PUBLIC_API_URL = 'http://api.test/api';
  await SecureStore.setItemAsync('survey.language', 'hi');
  await SecureStore.setItemAsync('survey.token', 'tok');
});

describe('Hindi UI', () => {
  it('login screen and its validation are in Hindi', async () => {
    await SecureStore.deleteItemAsync('survey.token');
    await renderRouter(routes, { initialUrl: '/login' });
    expect(await screen.findByText('सर्वेयर साइन इन')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'साइन इन करें →' }));
    expect(await screen.findByText('अपना यूज़रनेम डालें')).toBeOnTheScreen();
    expect(screen.getByText('अपना पासवर्ड डालें')).toBeOnTheScreen();
  });

  it('loads the survey list and the survey by code with lang=hi', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    expect(await screen.findByText('शुरू करने के लिए सर्वे चुनें')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('सर्वे कोड'), 'srv-nab1');
    await fireEvent.press(screen.getByRole('button', { name: 'आगे बढ़ें →' }));

    expect(await screen.findByText('नाबार्ड – वित्तीय ज्ञान')).toBeOnTheScreen();
    expect(urls()).toContain('/mobile/surveys?lang=hi');
    expect(urls()).toContain('/mobile/surveys/by-code/SRV-NAB1?lang=hi');
    expect(getCurrentSurvey()?.survey.title).toBe('नाबार्ड – वित्तीय ज्ञान');
    expect(screen.queryByText(/हिन्दी अनुवाद उपलब्ध नहीं है/)).toBeNull();
  });

  it('respondent validation messages are in Hindi', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.changeText(await screen.findByLabelText('सर्वे कोड'), 'SRV-NAB1');
    await fireEvent.press(screen.getByRole('button', { name: 'आगे बढ़ें →' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'जारी रखें →' }));

    expect(await screen.findByText('उत्तरदाता का नाम डालें')).toBeOnTheScreen();
    expect(screen.getByText('सही 10 अंकों का मोबाइल नंबर डालें')).toBeOnTheScreen();
    expect(screen.getByText('उत्तरदाता की सहमति ज़रूरी है')).toBeOnTheScreen();
  });

  it('shows a non-blocking notice when the Hindi translation failed', async () => {
    byCode = { ...hindiSurvey, lang: 'en', translation_error: 'Gemini unavailable', survey: { ...hindiSurvey.survey, title: 'NABARD' } };
    await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.changeText(await screen.findByLabelText('सर्वे कोड'), 'SRV-NAB1');
    await fireEvent.press(screen.getByRole('button', { name: 'आगे बढ़ें →' }));

    expect(await screen.findByText('हिन्दी अनुवाद उपलब्ध नहीं है — अंग्रेज़ी में दिखाया जा रहा है')).toBeOnTheScreen();
    expect(screen.getByText('NABARD')).toBeOnTheScreen();
    expect(screen.getByLabelText('उत्तरदाता का नाम')).toBeOnTheScreen();
  });

  it('question screen, drawer and review/submit are in Hindi', async () => {
    setCurrentSurvey(hindiSurvey as never);
    await renderRouter(routes, { initialUrl: '/response/249' });
    expect(await screen.findByText('प्रश्न 1/4')).toBeOnTheScreen();
    expect(screen.getByText('कोई एक चुनें')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'अगला' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('आगे बढ़ने के लिए इस प्रश्न का उत्तर दें');

    await fireEvent.press(screen.getByRole('button', { name: 'प्रश्न सूची खोलें' }));
    const drawer = await screen.findByTestId('question-drawer');
    expect(within(drawer).getByText('2 में से 0 के उत्तर दिए')).toBeOnTheScreen();
    await fireEvent.press(within(drawer).getByRole('button', { name: 'उत्तरों की समीक्षा करें' }));

    expect(await screen.findByText('उत्तरों की समीक्षा')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'जवाब जमा करें' })).toBeOnTheScreen();
    expect(screen.getByText('जमा करने के बाद बदलाव नहीं कर सकते')).toBeOnTheScreen();
  });
});
