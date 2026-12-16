/** API 오류와 렌더링 오류를 각 보고 경계에서 처리한다. */
import * as Sentry from '@sentry/nextjs';

import { getErrorStatus, isApiClientError } from '@/shared/api/api-error';

export { getErrorStatus };

type ErrorReportTags = Record<string, boolean | number | string>;

function toReportableException(error: unknown): Error {
  if (error instanceof Error) {
    return error;
  }

  return new Error('Unexpected non-Error exception.');
}

export function captureException(error: unknown, tags: ErrorReportTags): void {
  Sentry.captureException(toReportableException(error), { tags });
}

export function captureQueryError(error: unknown, operation: 'mutation' | 'query'): void {
  if (typeof window === 'undefined') {
    return;
  }

  const status = getErrorStatus(error);

  if (status === undefined || status < 500) {
    return;
  }

  captureException(error, {
    feature: 'api-client',
    'http.status_code': status,
    operation,
  });
}

export function captureBoundaryError(error: unknown, tags: ErrorReportTags): void {
  if (isApiClientError(error) || getErrorStatus(error) !== undefined) {
    return;
  }

  captureException(error, tags);
}
