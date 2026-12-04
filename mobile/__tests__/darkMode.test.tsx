import { renderRouter, screen } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import Layout from '../app/_layout';
import ResponseScreen from '../app/response/[id]';
import { setCurrentSurvey } from '../src/survey/store';
import { colors, darkColors } from '../src/theme';
import { jsonResponse, surveyor } from '../test-utils/helpers';
import { sampleQuestions } from '../test-utils/questions';

jest.mock('expo-secure-store', () => jest.requireActual('../test-utils/helpers').memorySecureStore());
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: jest.fn(() => 'light') }));

const useColorSchemeMock = jest.requireMock('react-native/Libraries/Utilities/useColorScheme').default as jest.Mock;

process.env.EXPO_PUBLIC_API_URL = 'http://api.test/api';
const fetchMock = jest.fn();
globalThis.fetch = fetchMock as unknown as typeof fetch;

beforeEach(async () => {
  useColorSchemeMock.mockReturnValue('light');
  setCurrentSurvey({
    survey: { id: 1, code: 'SRV-NAB1', title: 'NABARD', description: null, intro_script: null },
    version: { id: 7, version_number: 1, version_name: 'v1.0', published_at: null },
    questions: sampleQuestions,
  });
  await jest.requireMock('expo-secure-store').setItemAsync('survey.token', 'tok');
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string) => {
    const path = url.replace(/^.*\/api/, '');
    if (path === '/auth/me') return jsonResponse(200, surveyor);
    if (path === '/responses/249') {
      return jsonResponse(200, {
        id: 249,
        public_id: 'R-0249',
        respondent_name: 'Ramesh Kumar',
        respondent_mobile: '9876543210',
        status: 'in_progress',
        started_at: '2026-11-30T10:30:12Z',
        answers: [],
      });
    }
    return jsonResponse(500, { detail: `unmocked ${path}` });
  });
});

const background = async () => {
  await renderRouter({ _layout: Layout, 'response/[id]': ResponseScreen }, { initialUrl: '/response/249' });
  await screen.findByText('Q 1 of 4');
  return StyleSheet.flatten(screen.getByTestId('response-screen').props.style).backgroundColor;
};

describe('dark mode (X9)', () => {
  it('uses the light background by default', async () => {
    expect(await background()).toBe(colors.background);
  });

  // Product decision: the app is light-only, even when the phone is in dark mode
  // (Expo Go ignores app.json "userInterfaceStyle"). darkColors is kept for later.
  it('stays light when the system scheme is dark', async () => {
    useColorSchemeMock.mockReturnValue('dark');
    expect(await background()).toBe(colors.background);
  });

  it('AI-mode and result colours are light too when the phone is dark', () => {
    useColorSchemeMock.mockReturnValue('dark');
    const { appColorScheme } = jest.requireActual('../src/theme');
    expect(appColorScheme()).toBe('light');
  });

  it('darkColors has the same keys as colors', () => {
    expect(Object.keys(darkColors).sort()).toEqual(Object.keys(colors).sort());
  });
});
