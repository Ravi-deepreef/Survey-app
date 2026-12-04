import * as SecureStore from 'expo-secure-store';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import Layout from '../app/_layout';
import ChangePassword from '../app/change-password';
import Home from '../app/index';
import Login from '../app/login';
import { jsonResponse, surveyor } from '../test-utils/helpers';

jest.mock('expo-secure-store', () => jest.requireActual('../test-utils/helpers').memorySecureStore());

const fetchMock = jest.fn();
globalThis.fetch = fetchMock as unknown as typeof fetch;

const routes = { _layout: Layout, index: Home, login: Login, 'change-password': ChangePassword };
const flagged = { ...surveyor, must_change_password: true };
const changeButton = () => screen.findByRole('button', { name: /change password/i });

beforeEach(async () => {
  fetchMock.mockReset();
  process.env.EXPO_PUBLIC_API_URL = 'http://api.test/api';
  await SecureStore.deleteItemAsync('survey.token');
  // Language already chosen on this device, so sign-in goes straight to survey selection.
  await SecureStore.setItemAsync('survey.language', 'en');
});

async function openFlaggedSession() {
  await SecureStore.setItemAsync('survey.token', 'saved');
  fetchMock.mockResolvedValueOnce(jsonResponse(200, flagged));
  await renderRouter(routes, { initialUrl: '/' });
  expect(await changeButton()).toBeOnTheScreen();
  expect(screen).toHavePathname('/change-password');
}

async function fillAndSubmit(current: string, next: string, confirm: string) {
  await fireEvent.changeText(screen.getByLabelText('Current password'), current);
  await fireEvent.changeText(screen.getByLabelText('New password'), next);
  await fireEvent.changeText(screen.getByLabelText('Confirm new password'), confirm);
  await fireEvent.press(screen.getByRole('button', { name: /change password/i }));
}

describe('forced change password', () => {
  it('redirects to change password after login when the flag is set', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    expect(await screen.findByRole('button', { name: /sign in/i })).toBeOnTheScreen();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { access_token: 'tok', token_type: 'bearer', user: flagged }),
    );

    await fireEvent.changeText(screen.getByLabelText('Username'), 'anita.sharma');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'Tmp-7Kq2-xP9');
    await fireEvent.press(screen.getByRole('button', { name: /sign in/i }));

    expect(await changeButton()).toBeOnTheScreen();
    expect(screen).toHavePathname('/change-password');
  });

  it('redirects home to change password for a restored session with the flag set', async () => {
    await openFlaggedSession();
    expect(screen.queryByText('Hi, Anita Sharma')).toBeNull();
  });

  it('validates length and match without calling the API', async () => {
    await openFlaggedSession();
    fetchMock.mockClear();

    await fillAndSubmit('', 'short', 'other');

    expect(await screen.findByText('Enter your current password')).toBeOnTheScreen();
    expect(screen.getByText('New password must be at least 8 characters')).toBeOnTheScreen();
    expect(screen.getByText('Passwords do not match')).toBeOnTheScreen();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('posts the change, clears the flag, and goes home', async () => {
    await openFlaggedSession();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, surveyor));

    await fillAndSubmit('Tmp-7Kq2-xP9', 'anita-new-2026', 'anita-new-2026');

    expect(await screen.findByText('Hi, Anita Sharma')).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe('http://api.test/api/auth/change-password');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer saved');
    expect(JSON.parse(init.body)).toEqual({
      old_password: 'Tmp-7Kq2-xP9',
      new_password: 'anita-new-2026',
    });
  });

  it('shows the API error as an alert and stays on the screen', async () => {
    await openFlaggedSession();
    fetchMock.mockResolvedValueOnce(jsonResponse(422, { detail: 'Old password is incorrect' }));

    await fillAndSubmit('wrong-password', 'anita-new-2026', 'anita-new-2026');

    expect(await screen.findByRole('alert')).toHaveTextContent('Old password is incorrect');
    expect(screen).toHavePathname('/change-password');
  });
});
