// Lokalt API-lag: samme signatur som portalen, men window.fetch er omdirigert til Electron-IPC (se main.tsx).
export const API_URL = "";
export function hentToken() { return "lokal"; }
export async function api(path: string, opts: RequestInit = {}): Promise<Response> {
  const headers = opts.body instanceof FormData ? { ...(opts.headers as Record<string, string>) } : { "Content-Type": "application/json", ...(opts.headers as Record<string, string>) };
  return fetch(API_URL + path, { ...opts, headers });
}
