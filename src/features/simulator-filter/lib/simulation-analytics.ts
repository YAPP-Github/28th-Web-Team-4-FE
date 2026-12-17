import type { SimulationRequest } from '@/shared/api/generated';
import { getAnalyticsBudgetBucket } from '@/shared/lib/analytics/classification';
import type { AnalyticsEventProperties } from '@/shared/lib/analytics/events';

export function getSimulationAnalyticsProperties(
  request: SimulationRequest,
): AnalyticsEventProperties<'budget_simulation_start'> {
  return {
    budget_bucket: getAnalyticsBudgetBucket(request.totalBudgetWon),
    period: request.period,
    channel_count: request.allocations.length,
  };
}
