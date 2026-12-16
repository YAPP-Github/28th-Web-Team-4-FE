import type { SimulationRequest } from '@/shared/api/generated';
import type { AnalyticsEventProperties } from '@/shared/lib/analytics/events';

export function getSimulationBudgetBucket(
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

export function getSimulationAnalyticsProperties(
  request: SimulationRequest,
): AnalyticsEventProperties<'budget_simulation_start'> {
  return {
    budget_bucket: getSimulationBudgetBucket(request.totalBudgetWon),
    period: request.period,
    channel_count: request.allocations.length,
  };
}

export function getSimulationErrorCode(
  error: unknown,
): AnalyticsEventProperties<'budget_simulation_fail'>['error_code'] {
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
