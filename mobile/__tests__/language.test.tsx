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

async function signIn(username: string, password: string, submit: RegExp) {
  await fireEvent.changeText(await screen.findByLabelText(username), 'anita.sharma');
  await fireEvent.changeText(screen.getByLabelText(password), 'survey123');
  await fireEvent.press(screen.getByRole('button', { name: submit }));
}

describe('language screen on first launch', () => {
  it('comes before login when no language has been chosen, with both options', async () => {
    await renderRouter(routes, { initialUrl: '/' });

    expect(await screen.findByText('Choose your language')).toBeOnTheScreen();
    expect(screen.getByText('अपनी भाषा चुनें')).toBeOnTheScreen();
    expect(screen).toHavePathname('/language');
    expect(screen.getByRole('radio', { name: /English/ })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: /हिन्दी/ })).toBeOnTheScreen();
    expect(screen.queryByLabelText('Username')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Hindi: saves the choice, shows the login screen in Hindi, then survey selection in Hindi', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.press(await screen.findByRole('radio', { name: /हिन्दी/ }));
    expect(screen.getByRole('radio', { name: /हिन्दी/ })).toBeChecked();
    await fireEvent.press(screen.getByRole('button', { name: 'हिन्दी में आगे बढ़ें' }));

    expect(await screen.findByText('सर्वेयर साइन इन')).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
    expect(await SecureStore.getItemAsync('survey.language')).toBe('hi');

    await signIn('यूज़रनेम', 'पासवर्ड', /साइन इन करें/);
    expect(await screen.findByText('नमस्ते, Anita Sharma')).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
  });

  it('English: continues to the English login, then survey selection in English', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Continue in English' }));

    expect(await screen.findByText('Surveyor sign in')).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
    expect(await SecureStore.getItemAsync('survey.language')).toBe('en');

    await signIn('Username', 'Password', /sign in/i);
    expect(await screen.findByText('Hi, Anita Sharma')).toBeOnTheScreen();
  });

  it('is skipped when a language was already chosen: the app opens on login in that language', async () => {
    await SecureStore.setItemAsync('survey.language', 'hi');
    await renderRouter(routes, { initialUrl: '/' });

    expect(await screen.findByText('सर्वेयर साइन इन')).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
  });

  it('is still shown after sign-in for a signed-in user with no saved language (older install)', async () => {
    await SecureStore.setItemAsync('survey.token', 'saved');
    await renderRouter(routes, { initialUrl: '/' });

    expect(await screen.findByText('Choose your language')).toBeOnTheScreen();
    expect(screen).toHavePathname('/language');
    await fireEvent.press(screen.getByRole('button', { name: 'Continue in English' }));
    expect(await screen.findByText('Hi, Anita Sharma')).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
  });
});

describe('language switch on the login screen', () => {
  it('shows English | हिन्दी with the current language selected', async () => {
    await SecureStore.setItemAsync('survey.language', 'en');
    await renderRouter(routes, { initialUrl: '/' });

    expect(await screen.findByText('Surveyor sign in')).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'English' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'हिन्दी' })).not.toBeChecked();
  });

  it('switches the login screen language at once and saves it', async () => {
    await SecureStore.setItemAsync('survey.language', 'en');
    await renderRouter(routes, { initialUrl: '/' });
    await screen.findByText('Surveyor sign in');

    await fireEvent.press(screen.getByRole('radio', { name: 'हिन्दी' }));
    expect(await screen.findByText('सर्वेयर साइन इन')).toBeOnTheScreen();
    expect(screen.getByLabelText('यूज़रनेम')).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'हिन्दी' })).toBeChecked();
    expect(screen).toHavePathname('/login');
    expect(await SecureStore.getItemAsync('survey.language')).toBe('hi');

    await fireEvent.press(screen.getByRole('radio', { name: 'English' }));
    expect(await screen.findByText('Surveyor sign in')).toBeOnTheScreen();
    expect(await SecureStore.getItemAsync('survey.language')).toBe('en');
  });

  it('keeps what was typed when the language is switched', async () => {
    await SecureStore.setItemAsync('survey.language', 'en');
    await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.changeText(await screen.findByLabelText('Username'), 'anita.sharma');

    await fireEvent.press(screen.getByRole('radio', { name: 'हिन्दी' }));
    expect(await screen.findByLabelText('यूज़रनेम')).toHaveDisplayValue('anita.sharma');
  });
});

describe('change language after sign-in', () => {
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
