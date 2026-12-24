import { apiRequest } from '@/lib/api-client';
import {
  clearAccessToken,
  getAccessToken,
  getStoredUser,
  setStoredUser,
} from '@/lib/auth';
import { env } from '@/lib/env';
import { MOCK_DEMO_USER } from '@/lib/mock-data';
import { ApiResponse, User } from '@/types';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

interface AuthResponseData {
  user: User;
  accessToken?: string;
  token?: string;
}

export const authService = {
  async login(payload: LoginPayload): Promise<ApiResponse<AuthResponseData>> {
    if (env.useMockApi) {
      const user: User = {
        ...MOCK_DEMO_USER,
        email: payload.email,
        name:
          payload.email === MOCK_DEMO_USER.email
            ? MOCK_DEMO_USER.name
            : payload.email.split('@')[0] || 'Memoraq User',
      };
      const token = `mock_jwt_${btoa(payload.email)}`;
      setStoredUser(user);
      return {
        statusCode: 200,
        success: true,
        message: 'Signed in successfully',
        data: { user, accessToken: token },
      };
    }

    const res = await apiRequest<AuthResponseData & { token?: string }>('/auth/login', {
      method: 'POST',
      body: {
        email: payload.email,
        password: payload.password,
      },
      skipAuth: true,
    });
    const accessToken = res.data?.accessToken ?? res.data?.token;
    if (!res.data?.user || !accessToken) {
      throw new Error('The API login response did not include a user and token.');
    }
    setStoredUser(res.data.user);
    return { ...res, data: { user: res.data.user, accessToken } };
  },

  async register(
    payload: RegisterPayload,
  ): Promise<ApiResponse<AuthResponseData>> {
    if (env.useMockApi) {
      const user: User = {
        id: `usr_${Date.now()}`,
        name: payload.name,
        email: payload.email,
        role: 'Workspace Member',
        createdAt: new Date().toISOString(),
      };
      const token = `mock_jwt_${btoa(payload.email)}`;
      setStoredUser(user);
      return {
        statusCode: 201,
        success: true,
        message: 'Account created successfully',
        data: { user, accessToken: token },
      };
    }

    const res = await apiRequest<AuthResponseData>('/auth/register', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    });

    return res;
  },

  async verifyEmail(token: string): Promise<void> {
    if (env.useMockApi) return;
    await apiRequest('/auth/verify-email', {
      method: 'POST',
      body: { token },
      skipAuth: true,
    });
  },

  async resendVerification(email: string): Promise<void> {
    if (env.useMockApi) return;
    await apiRequest('/auth/resend-verification', {
      method: 'POST',
      body: { email },
      skipAuth: true,
    });
  },

  async requestPasswordReset(email: string): Promise<void> {
    if (env.useMockApi) return;
    await apiRequest('/auth/forgot-password', {
      method: 'POST',
      body: { email },
      skipAuth: true,
    });
  },

  async resetPassword(token: string, password: string, confirmPassword: string): Promise<void> {
    if (env.useMockApi) return;
    await apiRequest('/auth/reset-password', {
      method: 'POST',
      body: { token, password, confirmPassword },
      skipAuth: true,
    });
  },

  async getCurrentUser(): Promise<User | null> {
    const token = getAccessToken();
    const cached = getStoredUser();

    if (env.useMockApi) {
      if (!token) return null;
      return cached ?? MOCK_DEMO_USER;
    }

    if (!token) return null;

    try {
      const res = await apiRequest<User>('/users/me', { method: 'GET' });
      if (res.data) {
        setStoredUser(res.data);
        return res.data;
      }
      return null;
    } catch {
      clearAccessToken();
      return null;
    }
  },

  async updateProfile(name: string): Promise<User> {
    if (env.useMockApi) {
      const updated = { ...(getStoredUser() ?? MOCK_DEMO_USER), name: name.trim() };
      setStoredUser(updated);
      return updated;
    }
    const response = await apiRequest<User>('/users/me', { method: 'PATCH', body: { name } });
    if (!response.data) throw new Error('The server did not return the updated profile.');
    setStoredUser(response.data);
    return response.data;
  },

  async logout(): Promise<void> {
    clearAccessToken();
  },
};
