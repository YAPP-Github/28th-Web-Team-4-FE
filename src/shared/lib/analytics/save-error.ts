/** 오류 원문이나 서버 코드를 전송하지 않고 범주만 반환한다. */
export function getSaveAnalyticsErrorCode(
  error: unknown,
):
  | 'network_error'
  | 'timeout'
  | 'unauthorized'
  | 'forbidden'
  | 'validation_error'
  | 'rate_limited'
  | 'server_error'
  | 'unknown' {
  if (error instanceof DOMException && error.name === 'TimeoutError') {
    return 'timeout';
  }
  if (error instanceof TypeError) {
    return 'network_error';
  }
  const source = error instanceof Error && error.cause ? error.cause : error;
  if (
    source &&
    typeof source === 'object' &&
    'response' in source &&
    source.response instanceof Response
  ) {
    const status = source.response.status;
    if (status === 401) {
      return 'unauthorized';
    }
    if (status === 403) {
      return 'forbidden';
    }
    if (status === 429) {
      return 'rate_limited';
    }
    if (status >= 500) {
      return 'server_error';
    }
    if (status >= 400) {
      return 'validation_error';
    }
  }
  return 'unknown';
}

export function getSaveBudgetBucket(budget: number) {
  if (!Number.isFinite(budget) || budget < 0) {
    return 'unknown';
  }
  if (budget === 0) {
    return 'zero';
  }
  if (budget < 500_000) {
    return 'under_500k';
  }
  if (budget < 2_000_000) {
    return '500k_to_under_2m';
  }
  if (budget < 5_000_000) {
    return '2m_to_under_5m';
  }
  if (budget <= 10_000_000) {
    return '5m_to_10m';
  }
  return 'over_10m';
}
