import { ApiClientError } from '@/lib/api-client';

export const DOCUMENT_FAILURE_MESSAGE =
  'We couldn’t process this document. Please retry it or delete it and upload it again.';

export function getUserFacingErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  if (!(error instanceof ApiClientError)) {
    return fallback;
  }

  switch (error.statusCode) {
    case 0:
      return 'We couldn’t connect to the server. Check your connection and try again.';
    case 401:
      return 'We couldn’t verify your sign-in. Please sign in and try again.';
    case 403:
      return 'You don’t have permission to do that.';
    case 404:
      return 'We couldn’t find that item. Refresh the page and try again.';
    case 409:
      return 'This item has changed. Refresh the page and try again.';
    case 400:
    case 422:
      return 'We couldn’t complete that request. Check the information and try again.';
    default:
      return fallback;
  }
}
