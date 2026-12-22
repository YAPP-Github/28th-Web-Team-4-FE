/** 예상된 실패를 제외하고 API와 도메인 오류에 검색용 태그를 붙인다. */
import type { ErrorEvent, EventHint } from '@sentry/nextjs';
import { ZodError } from 'zod';

import { getApiErrorInfo, getErrorStatus } from '@/shared/api/api-error';

function isDomainError(error: unknown): error is Error & {
  domain: string;
  operation: string;
  code: string;
  stage?: string;
} {
  return error instanceof Error && 'domain' in error && 'operation' in error && 'code' in error;
}

/** Query의 최종 실패를 분류한다. SDK 요청 검증은 응답이 없다. */
export function getErrorKind(error: unknown) {
  const status = getErrorStatus(error);
  if (status !== undefined && status >= 400) {
    return status >= 500 && status < 600 ? 'http' : undefined;
  }
  if (error instanceof ZodError) {
    return getApiErrorInfo(error) && status === undefined ? undefined : 'response_validation';
  }
  if (error instanceof SyntaxError && status !== undefined && status >= 200 && status < 300) {
    return 'response_validation';
  }
  return isDomainError(error) ? 'domain' : undefined;
}

const fetchMessages = new Set([
  'Failed to fetch',
  'Load failed',
  'NetworkError when attempting to fetch resource.',
]);

function isNetworkFailure(error: unknown) {
  return (
    (error instanceof Error || error instanceof DOMException) &&
    (['AbortError', 'TimeoutError', 'NetworkError'].includes(error.name) ||
      (error instanceof TypeError && fetchMessages.has(error.message)))
  );
}

/** 예상된 실패는 제외하고 Sentry의 기본 그룹화와 부가 정보를 유지한다. */
export function beforeSendError(event: ErrorEvent, hint: EventHint): ErrorEvent | null {
  const error = hint.originalException;
  const cause = error instanceof Error ? error.cause : undefined;
  const status = getErrorStatus(error) ?? getErrorStatus(cause);
  if (
    (status !== undefined && status >= 400 && status < 500) ||
    isNetworkFailure(error) ||
    isNetworkFailure(cause)
  ) {
    return null;
  }

  const api = getApiErrorInfo(error) ?? getApiErrorInfo(cause);
  const kind = getErrorKind(cause) ?? getErrorKind(error);
  event.tags = {
    ...event.tags,
    ...(kind && { error_kind: kind }),
    ...(status !== undefined && { http_status: status }),
    ...(api?.method && { api_method: api.method }),
    ...(api?.endpoint && { api_endpoint: api.endpoint }),
    ...(isDomainError(error) && {
      domain: error.domain,
      operation: error.operation,
      error_code: error.code,
      stage: error.stage,
    }),
  };

  return event;
}
