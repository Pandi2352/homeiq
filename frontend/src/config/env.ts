/** Checked at startup, so a missing value fails early with a clear message. */
function required(name: string, value: unknown): string {
  if (typeof value !== 'string' || !value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

const apiUrl = required('VITE_API_URL', import.meta.env.VITE_API_URL).replace(/\/+$/, '');
const rawWs = import.meta.env.VITE_WS_URL as string | undefined;

export const env = {
  apiUrl,
  wsUrl: rawWs ? rawWs.replace(/\/+$/, '') : apiUrl.replace(/^http/, 'ws').replace(/\/api$/, '/ws'),
};
