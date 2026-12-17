/** API 오류와 렌더링 오류를 각 보고 경계에서 처리한다. */
import * as Sentry from '@sentry/nextjs';

import { getApiErrorInfo, getErrorStatus } from '@/shared/api/api-error';
import { getErrorKind } from './policy';

export { getErrorStatus };

type ErrorReportTags = Record<string, boolean | number | string>;
const reported = new WeakSet<object>();

function send(error: unknown, tags: ErrorReportTags): void {
  const exception = error instanceof Error ? error : new Error('Unexpected non-Error exception.');
  try {
    Sentry.captureException(exception, { tags });
  } catch {
    // 관측 오류가 사용자 작업을 중단하지 않도록 한다.
  }
}

/** 작업 실패 한 건이 직접 보고, Query, 렌더링 경계를 거쳐도 한 번만 보낸다. */
export function captureException(error: unknown, tags: ErrorReportTags): void {
  if (typeof error === 'object' && error !== null) {
    const cause = error instanceof Error ? error.cause : undefined;
    if (reported.has(error) || (cause instanceof Error && reported.has(cause))) {
      return;
    }
    reported.add(error);
    if (cause instanceof Error) {
      reported.add(cause);
    }
  }
  send(error, tags);
}

export function captureQueryError(error: unknown, operation: 'mutation' | 'query'): void {
  if (typeof window === 'undefined' || !getErrorKind(error)) {
    return;
  }
  const status = getErrorStatus(error);
  captureException(error, {
    feature: 'api-client',
    ...(status === undefined ? {} : { 'http.status_code': status }),
    operation,
  });
}

export function captureBoundaryError(error: unknown, tags: ErrorReportTags): void {
  if (
    (typeof error === 'object' && error !== null && reported.has(error)) ||
    getApiErrorInfo(error) ||
    getErrorStatus(error) !== undefined
  ) {
    return;
  }
  send(error, tags);
}
