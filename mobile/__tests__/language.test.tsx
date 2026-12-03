import * as SecureStore from 'expo-secure-store';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import Layout from '../app/_layout';
import Home from '../app/index';
import Language from '../app/language';
import Login from '../app/login';
import { jsonResponse, surveyor } from '../test-utils/helpers';

jest.mock('expo-secure-store', () => jest.requireActual('../test-utils/helpers').memorySecureStore());

const fetchMock = jest.fn();
globalThis.fetch = fetchMock as unknown as typeof fetch;

const routes = { _layout: Layout, index: Home, login: Login, language: Language };

beforeEach(async () => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string) => {
    const path = url.replace('http://api.test/api', '');
    if (path === '/auth/me') return jsonResponse(200, surveyor);
    if (path === '/auth/login') {
      return jsonResponse(200, { access_token: 'tok', token_type: 'bearer', user: surveyor });
    }
    if (path.startsWith('/mobile/surveys')) return jsonResponse(200, []);
    return jsonResponse(500, { detail: 'unmocked' });
  });
  process.env.EXPO_PUBLIC_API_URL = 'http://api.test/api';
  await SecureStore.deleteItemAsync('survey.token');
  await SecureStore.deleteItemAsync('survey.language');
});

async function signIn() {
  await renderRouter(routes, { initialUrl: '/' });
  await fireEvent.changeText(await screen.findByLabelText('Username'), 'anita.sharma');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'survey123');
  await fireEvent.press(screen.getByRole('button', { name: /sign in/i }));
}

describe('language screen', () => {
  it('is shown right after sign-in when no language has been chosen, with both options', async () => {
    await signIn();

    expect(await screen.findByText('Choose your language')).toBeOnTheScreen();
    expect(screen.getByText('अपनी भाषा चुनें')).toBeOnTheScreen();
    expect(screen).toHavePathname('/language');
    expect(screen.getByRole('radio', { name: /English/ })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: /हिन्दी/ })).toBeOnTheScreen();
    expect(screen.getByText('Hindi')).toBeOnTheScreen();
  });

  it('continue saves the language and goes to survey selection in that language', async () => {
    await signIn();
    await fireEvent.press(await screen.findByRole('radio', { name: /हिन्दी/ }));
    expect(screen.getByRole('radio', { name: /हिन्दी/ })).toBeChecked();

    await fireEvent.press(screen.getByRole('button', { name: 'हिन्दी में आगे बढ़ें' }));

    expect(await screen.findByText('नमस्ते, Anita Sharma')).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
    expect(await SecureStore.getItemAsync('survey.language')).toBe('hi');
  });

  it('English continues in English', async () => {
    await signIn();
    await fireEvent.press(await screen.findByRole('button', { name: 'Continue in English' }));
    expect(await screen.findByText('Hi, Anita Sharma')).toBeOnTheScreen();
    expect(await SecureStore.getItemAsync('survey.language')).toBe('en');
  });

  it('is skipped when a language was already chosen', async () => {
    await SecureStore.setItemAsync('survey.language', 'en');
    await signIn();
    expect(await screen.findByText('Hi, Anita Sharma')).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
  });

  it('survey selection has a "Change language" entry that opens the language screen', async () => {
    await SecureStore.setItemAsync('survey.language', 'en');
    await SecureStore.setItemAsync('survey.token', 'saved');
    await renderRouter(routes, { initialUrl: '/' });
    await screen.findByText('Hi, Anita Sharma');

    await fireEvent.press(screen.getByRole('button', { name: 'Change language' }));
    expect(await screen.findByText('Choose your language')).toBeOnTheScreen();
    expect(screen).toHavePathname('/language');
    expect(screen.getByRole('radio', { name: /English/ })).toBeChecked();

    await fireEvent.press(screen.getByRole('radio', { name: /हिन्दी/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'हिन्दी में आगे बढ़ें' }));
    expect(await screen.findByText('नमस्ते, Anita Sharma')).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
  });
});
