const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem('sp_access_token');
}

export function setStoredTokens(accessToken: string | null, refreshToken?: string | null) {
  if (typeof window === 'undefined') return;
  if (accessToken) {
    window.localStorage.setItem('sp_access_token', accessToken);
  } else {
    window.localStorage.removeItem('sp_access_token');
  }
  if (refreshToken !== undefined) {
    if (refreshToken) {
      window.localStorage.setItem('sp_refresh_token', refreshToken);
    } else {
      window.localStorage.removeItem('sp_refresh_token');
    }
  }
}

async function refreshSession(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const refreshToken = window.localStorage.getItem('sp_refresh_token');
  if (!refreshToken) return null;

  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) {
      setStoredTokens(null, null);
      return null;
    }
    const json = await res.json();
    const newAccess = json?.data?.accessToken as string | undefined;
    const newRefresh = json?.data?.refreshToken as string | undefined;
    if (newAccess) {
      setStoredTokens(newAccess, newRefresh);
      return newAccess;
    }
    return null;
  } catch {
    return null;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipAuthRetry?: boolean } = {}
): Promise<T> {
  const { skipAuthRetry, headers, ...rest } = options;
  const token = getAccessToken();

  const res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(headers ?? {}),
    },
  });

  if (res.status === 401 && !skipAuthRetry && typeof window !== 'undefined') {
    const refreshed = await refreshSession();
    if (refreshed) {
      return apiRequest<T>(path, { ...options, skipAuthRetry: true });
    }
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      res.status,
      body?.error?.code ?? 'REQUEST_FAILED',
      body?.error?.message ?? `Request failed (${res.status})`,
      body?.error?.details
    );
  }

  return body.data as T;
}

export function getApiRootUrl(): string {
  return API_BASE.replace(/\/api\/v1$/, '');
}
