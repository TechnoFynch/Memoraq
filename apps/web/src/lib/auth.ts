import { User } from '@/types';
import { env } from '@/lib/env';

const TOKEN_STORAGE_KEY = 'memoraq_access_token';
const USER_STORAGE_KEY = 'memoraq_user';

export function getAccessToken(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  if (!env.useMockApi) return null;
  return (
    window.localStorage.getItem(TOKEN_STORAGE_KEY) ??
    window.sessionStorage.getItem(TOKEN_STORAGE_KEY)
  );
}

export function setAccessToken(token: string, remember = true): void {
  if (typeof window === 'undefined') {
    return;
  }
  if (!env.useMockApi) return;
  if (remember) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } else {
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function clearAccessToken(): void {
  if (typeof window === 'undefined') {
    return;
  }
  if (env.useMockApi) {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  }
  window.localStorage.removeItem(USER_STORAGE_KEY);
}

export function getStoredUser(): User | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const raw = window.localStorage.getItem(USER_STORAGE_KEY);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export function setStoredUser(user: User): void {
  if (typeof window === 'undefined') {
    return;
  }
  window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
}
