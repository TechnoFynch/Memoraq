export const env = {
  apiBaseUrl: process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? '',
  wsBaseUrl: process.env.NEXT_PUBLIC_WS_URL?.replace(/\/$/, '') ?? '',
  useMockApi:
    !process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_USE_MOCK_API === 'true',
} as const;
