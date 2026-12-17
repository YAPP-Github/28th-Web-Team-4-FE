import type { AnalyticsEventProperties } from './events';

/** 슬라이더 단위 변환은 호출부에서 마치고 원 단위 금액만 받는다. */
export function getAnalyticsBudgetBucket(
  won: number,
): AnalyticsEventProperties<'budget_simulation_start'>['budget_bucket'] {
  if (!Number.isFinite(won) || won < 0) {
    return 'unknown';
  }
  if (won === 0) {
    return 'zero';
  }
  if (won < 500_000) {
    return 'under_500k';
  }
  if (won < 2_000_000) {
    return '500k_to_under_2m';
  }
  if (won < 5_000_000) {
    return '2m_to_under_5m';
  }
  if (won <= 10_000_000) {
    return '5m_to_10m';
  }
  return 'over_10m';
}

function getErrorResponse(error: unknown): Response | undefined {
  if (
    error &&
    typeof error === 'object' &&
    'response' in error &&
    error.response instanceof Response
  ) {
    return error.response;
  }
  return undefined;
}

/** 오류 원문과 응답 본문을 읽지 않고 허용된 범주만 반환한다. */
export function getAnalyticsErrorCode(
  error: unknown,
): AnalyticsEventProperties<'budget_simulation_fail'>['error_code'] {
  if (error instanceof DOMException && error.name === 'TimeoutError') {
    return 'timeout';
  }
  if (error instanceof TypeError) {
    return 'network_error';
  }
  const causeResponse = error instanceof Error ? getErrorResponse(error.cause) : undefined;
  const response = causeResponse ?? getErrorResponse(error);
  if (!response) {
    return 'unknown';
  }
  const { status } = response;
  if (status === 401) {
    return 'unauthorized';
  }
  if (status === 403) {
    return 'forbidden';
  }
  if (status === 429) {
    return 'rate_limited';
  }
  if (status >= 500 && status < 600) {
    return 'server_error';
  }
  if (status >= 400 && status < 500) {
    return 'validation_error';
  }
  return 'unknown';
}
