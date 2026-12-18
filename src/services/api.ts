/// <reference types="vite/client" />

// Base API URL from environment variables
// Set VITE_API_URL in your .env to point to your backend API
export const API_BASE = import.meta.env.VITE_API_URL || '';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ApiError {
  message: string;
  status: number;
}

export interface ApiResponseSuccess<T> {
  success: true;
  data: T;
  message?: string | null;
}

export interface ApiResponseError {
  success: false;
  error: ApiError;
}

export type ApiResponse<T> = ApiResponseSuccess<T> | ApiResponseError;

/**
 * Options for API requests.
 */
export interface ApiRequestOptions extends RequestInit {
  /** Bearer token for Auth0 authentication. Pass the result of
   *  `useAuth0().getAccessTokenSilently()` from a React component. */
  token?: string;
}

// ---------------------------------------------------------------------------
// Core request function
// ---------------------------------------------------------------------------

/**
 * Makes a fetch request to the API backend with optional Bearer token auth.
 *
 * - Base URL is taken from `import.meta.env.VITE_API_URL` (or `''` if not set).
 * - If a `token` is provided, an `Authorization: Bearer <token>` header is added.
 * - Returns a typed `ApiResponse` wrapper.
 *
 * Usage from a React component:
 *   const token = await useAuth0().getAccessTokenSilently();
 *   const result = await apiFetch<WorshipEvent[]>('/events', { method: 'GET' }, token);
 */
export async function apiFetch<T = any>(
  path: string,
  options: ApiRequestOptions = {},
  token?: string | undefined
): Promise<ApiResponse<T>> {
  const config: RequestInit = {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  };

  const url = `${API_BASE}${path}`;
  const response = await fetch(url, config);

  const result: T = await response.json();

  if (!response.ok) {
    return {
      success: false,
      error: {
        message: typeof result === 'object' && result !== null && 'message' in result
          ? (result as { message: string }).message
          : `API error: ${response.status}`,
        status: response.status,
      },
    };
  }

  return {
    success: true,
    data: result,
  };
}

// ---------------------------------------------------------------------------
// Convenience methods
// ---------------------------------------------------------------------------

/** GET request */
export async function apiGet<T = any>(path: string, options?: ApiRequestOptions & { token?: string }): Promise<ApiResponse<T>> {
  return apiFetch<T>(path, { method: 'GET' }, options?.token);
}

/** POST request */
export async function apiPost<T = any, B = any>(
  path: string,
  body: B,
  options?: ApiRequestOptions & { token?: string }
): Promise<ApiResponse<T>> {
  return apiFetch<T>(path, { method: 'POST', body: JSON.stringify(body) }, options?.token);
}

/** PUT request */
export async function apiPut<T = any, B = any>(
  path: string,
  body: B,
  options?: ApiRequestOptions & { token?: string }
): Promise<ApiResponse<T>> {
  return apiFetch<T>(path, { method: 'PUT', body: JSON.stringify(body) }, options?.token);
}

/** PATCH request */
export async function apiPatch<T = any, B = any>(
  path: string,
  body: B,
  options?: ApiRequestOptions & { token?: string }
): Promise<ApiResponse<T>> {
  return apiFetch<T>(path, { method: 'PATCH', body: JSON.stringify(body) }, options?.token);
}

/** DELETE request */
export async function apiDelete<T = any>(path: string, options?: ApiRequestOptions & { token?: string }): Promise<ApiResponse<T>> {
  return apiFetch<T>(path, { method: 'DELETE' }, options?.token);
}