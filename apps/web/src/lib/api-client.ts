import { clearAccessToken, getAccessToken } from '@/lib/auth';
import { env } from '@/lib/env';
import { ApiResponse } from '@/types';

export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly payload?: unknown;

  constructor(message: string, statusCode: number, payload?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.payload = payload;
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuth?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiResponse<T>> {
  if (!env.apiBaseUrl) {
    throw new ApiClientError(
      'NEXT_PUBLIC_API_URL is not configured',
      500,
    );
  }

  const headers = new Headers(options.headers);
  const isFormData =
    typeof FormData !== 'undefined' && options.body instanceof FormData;

  if (!isFormData && options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!options.skipAuth) {
    const token = getAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${env.apiBaseUrl}${path}`, {
      ...options,
      credentials: 'omit',
      headers,
      body: isFormData
        ? (options.body as FormData)
        : options.body !== undefined
          ? JSON.stringify(options.body)
          : undefined,
    });
  } catch (error) {
    throw new ApiClientError(
      `Unable to reach the API at ${env.apiBaseUrl}. Check that the API server is running and allows requests from this frontend.`,
      0,
      error,
    );
  }

  let parsed: ApiResponse<T> | null = null;
  try {
    parsed = (await response.json()) as ApiResponse<T>;
  } catch {
    parsed = null;
  }

  if (response.status === 401) {
    clearAccessToken();
  }

  if (!response.ok || (parsed && parsed.success === false)) {
    throw new ApiClientError(
      parsed?.message ?? `Request failed with status ${response.status}`,
      parsed?.statusCode ?? response.status,
      parsed,
    );
  }

  if (parsed) {
    return parsed;
  }

  return {
    statusCode: response.status,
    success: true,
    message: 'OK',
  };
}
