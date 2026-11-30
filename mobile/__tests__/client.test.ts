import * as SecureStore from 'expo-secure-store';

import { api, ApiError, setOnUnauthorized } from '../src/api/client';
import { jsonResponse } from '../test-utils/helpers';

jest.mock('expo-secure-store', () => jest.requireActual('../test-utils/helpers').memorySecureStore());

const fetchMock = jest.fn();
globalThis.fetch = fetchMock as unknown as typeof fetch;

const failure = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('expected the request to fail');
    },
    (e: ApiError) => e,
  );

beforeEach(async () => {
  fetchMock.mockReset();
  process.env.EXPO_PUBLIC_API_URL = 'http://api.test/api';
  await SecureStore.deleteItemAsync('survey.token');
});

describe('api client', () => {
  it('sends JSON with the Bearer token and returns the body', async () => {
    await SecureStore.setItemAsync('survey.token', 'abc');
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: 1 }));

    const data = await api<{ ok: number }>('/things', { method: 'POST', body: { a: 1 } });

    expect(data).toEqual({ ok: 1 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://api.test/api/things');
    expect(init.method).toBe('POST');
    expect(init.body).toBe(JSON.stringify({ a: 1 }));
    expect(init.headers.Authorization).toBe('Bearer abc');
    expect(init.headers['Content-Type']).toBe('application/json');
  });

  it('omits Authorization when there is no token', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, {}));
    await api('/things');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it('throws ApiError with a string detail', async () => {
    fetchMock.mockResolvedValue(jsonResponse(404, { detail: 'Survey not found' }));
    const err = await failure(api('/x'));
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(404);
    expect(err.message).toBe('Survey not found');
  });

  it('joins a 422 detail list as "field: msg"', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(422, {
        detail: [
          { loc: ['body', 'username'], msg: 'Field required', type: 'missing' },
          { loc: ['body', 'password'], msg: 'Field required', type: 'missing' },
        ],
      }),
    );
    const err = await failure(api('/x'));
    expect(err.status).toBe(422);
    expect(err.message).toBe('username: Field required, password: Field required');
  });

  it('on 401 clears the token and calls the onUnauthorized handler', async () => {
    await SecureStore.setItemAsync('survey.token', 'abc');
    const handler = jest.fn();
    setOnUnauthorized(handler);
    fetchMock.mockResolvedValue(jsonResponse(401, { detail: 'Not authenticated' }));

    const err = await failure(api('/x'));

    expect(err.status).toBe(401);
    expect(await SecureStore.getItemAsync('survey.token')).toBeNull();
    expect(handler).toHaveBeenCalledTimes(1);
    setOnUnauthorized(null);
  });
});
