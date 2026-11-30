// Shared test helpers: fetch Response builder and a sample user.
export function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

export const surveyor = {
  id: 2,
  name: 'Anita Sharma',
  username: 'anita.sharma',
  role: 'surveyor',
  must_change_password: false,
};

/** In-memory stand-in for expo-secure-store. Use inside jest.mock factories. */
export function memorySecureStore() {
  const mem: Record<string, string> = {};
  return {
    getItemAsync: jest.fn(async (k: string) => mem[k] ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => {
      mem[k] = v;
    }),
    deleteItemAsync: jest.fn(async (k: string) => {
      delete mem[k];
    }),
  };
}
