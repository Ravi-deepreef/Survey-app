import * as SecureStore from 'expo-secure-store';
import { Alert } from 'react-native';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import Layout from '../app/_layout';
import Home from '../app/index';
import Login from '../app/login';
import { api } from '../src/api/client';
import { jsonResponse, surveyor } from '../test-utils/helpers';

jest.mock('expo-secure-store', () => jest.requireActual('../test-utils/helpers').memorySecureStore());

const fetchMock = jest.fn();
globalThis.fetch = fetchMock as unknown as typeof fetch;

const routes = { _layout: Layout, index: Home, login: Login };
const signInButton = () => screen.findByRole('button', { name: /sign in/i });

beforeEach(async () => {
  fetchMock.mockReset();
  process.env.EXPO_PUBLIC_API_URL = 'http://api.test/api';
  await SecureStore.deleteItemAsync('survey.token');
  // Language already chosen on this device, so sign-in goes straight to survey selection.
  await SecureStore.setItemAsync('survey.language', 'en');
});

async function openLogin() {
  await renderRouter(routes, { initialUrl: '/' });
  expect(await signInButton()).toBeOnTheScreen();
}

async function fillAndSubmit(username: string, password: string) {
  await fireEvent.changeText(screen.getByLabelText('Username'), username);
  await fireEvent.changeText(screen.getByLabelText('Password'), password);
  await fireEvent.press(screen.getByRole('button', { name: /sign in/i }));
}

describe('login flow', () => {
  it('redirects to login when signed out and validates empty fields without calling the API', async () => {
    await openLogin();
    expect(screen).toHavePathname('/login');

    await fireEvent.press(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText('Enter your username')).toBeOnTheScreen();
    expect(screen.getByText('Enter your password')).toBeOnTheScreen();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('saves the token on success and shows the home screen', async () => {
    await openLogin();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { access_token: 'tok123', token_type: 'bearer', user: surveyor }),
    );

    await fillAndSubmit('anita.sharma', 'survey123');

    expect(await screen.findByText('Hi, Anita Sharma')).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
    expect(await SecureStore.getItemAsync('survey.token')).toBe('tok123');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://api.test/api/auth/login');
    expect(JSON.parse(init.body)).toEqual({
      username: 'anita.sharma',
      password: 'survey123',
      remember: true,
    });
  });

  it('shows the API error for a wrong password', async () => {
    await openLogin();
    fetchMock.mockResolvedValueOnce(jsonResponse(401, { detail: 'Invalid username or password' }));

    await fillAndSubmit('anita.sharma', 'wrong');

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid username or password');
    expect(await SecureStore.getItemAsync('survey.token')).toBeNull();
  });

  it('rejects admin accounts', async () => {
    await openLogin();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        access_token: 't',
        token_type: 'bearer',
        user: { ...surveyor, role: 'admin' },
      }),
    );

    await fillAndSubmit('admin@survey.app', 'admin123');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This app is for surveyors. Use the web console.',
    );
    expect(await SecureStore.getItemAsync('survey.token')).toBeNull();
  });

  it('forgot password tells the user to contact their admin', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await openLogin();
    await fireEvent.press(screen.getByText('Forgot password?'));
    expect(alertSpy).toHaveBeenCalledWith(
      'Forgot password?',
      'Contact your admin to reset your password.',
    );
  });
});

describe('signed-in session', () => {
  async function openSignedIn() {
    await SecureStore.setItemAsync('survey.token', 'saved');
    fetchMock.mockResolvedValueOnce(jsonResponse(200, surveyor));
    await renderRouter(routes, { initialUrl: '/' });
    expect(await screen.findByText('Hi, Anita Sharma')).toBeOnTheScreen();
    expect(fetchMock.mock.calls[0][0]).toBe('http://api.test/api/auth/me');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer saved');
  }

  it('restores the session from the stored token', async () => {
    await openSignedIn();
  });

  it('a 401 from the API clears the token and returns to login', async () => {
    await openSignedIn();
    fetchMock.mockResolvedValueOnce(jsonResponse(401, { detail: 'Not authenticated' }));

    await act(async () => {
      await api('/mobile/surveys').catch(() => {});
    });

    expect(await signInButton()).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
    expect(await SecureStore.getItemAsync('survey.token')).toBeNull();
  });

  it('sign out clears the token and returns to login', async () => {
    await openSignedIn();
    await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
    expect(await signInButton()).toBeOnTheScreen();
    expect(await SecureStore.getItemAsync('survey.token')).toBeNull();
  });
});
