import type { QueryClient } from '@tanstack/react-query';
import { captureAnalyticsEvent } from '@/shared/lib/analytics/capture';
import { ANALYTICS_EVENTS as events } from '@/shared/lib/analytics/events';

export type ComparisonEntryPoint = 'compare' | 'recommend';
type ComparisonVariant = 'before' | 'feedback' | 'skeleton' | 'route_prefetch' | 'after';
export type ComparisonFailureReason = 'cancelled' | 'api_error' | 'navigation_error' | 'timeout';

export type AttemptMetrics = {
  attemptId: string;
  entryPoint: ComparisonEntryPoint;
  variant: ComparisonVariant;
  repeatedClick: boolean;
  selectedChannelCount: number;
};

// 내부 쿼리 키와 원시 입력은 속성에 복사하지 않는다.
function properties(attempt: AttemptMetrics, durationMs: number) {
  return {
    attempt_id: attempt.attemptId,
    entry_point: attempt.entryPoint,
    variant: attempt.variant,
    duration_ms: durationMs,
  };
}

type CommonProperties = ReturnType<typeof properties>;
type TerminalProperties = CommonProperties & { repeated_click: boolean };
type ComparisonAnalyticsEvent =
  | {
      name: typeof events.channelComparisonStarted;
      properties: CommonProperties & { selected_channel_count: number };
    }
  | {
      name:
        | typeof events.channelComparisonFeedbackShown
        | typeof events.channelComparisonRouteEntered;
      properties: CommonProperties;
    }
  | { name: typeof events.channelComparisonRendered; properties: TerminalProperties }
  | {
      name: typeof events.channelComparisonFailed;
      properties: TerminalProperties & { failure_reason: ComparisonFailureReason };
    };

export function captureComparisonEvent(client: QueryClient, event: ComparisonAnalyticsEvent) {
  captureAnalyticsEvent(client, event);
}

export function createComparisonStartedEvent(attempt: AttemptMetrics): ComparisonAnalyticsEvent {
  return {
    name: events.channelComparisonStarted,
    properties: { ...properties(attempt, 0), selected_channel_count: attempt.selectedChannelCount },
  };
}

export function createComparisonRouteEnteredEvent(
  attempt: AttemptMetrics,
  ms: number,
): ComparisonAnalyticsEvent {
  return { name: events.channelComparisonRouteEntered, properties: properties(attempt, ms) };
}

export function createComparisonFeedbackShownEvent(
  attempt: AttemptMetrics,
  ms: number,
): ComparisonAnalyticsEvent {
  return { name: events.channelComparisonFeedbackShown, properties: properties(attempt, ms) };
}

export function createComparisonRenderedEvent(
  attempt: AttemptMetrics,
  ms: number,
): ComparisonAnalyticsEvent {
  return {
    name: events.channelComparisonRendered,
    properties: { ...properties(attempt, ms), repeated_click: attempt.repeatedClick },
  };
}

export function createComparisonFailedEvent(
  attempt: AttemptMetrics,
  ms: number,
  reason: ComparisonFailureReason,
): ComparisonAnalyticsEvent {
  return {
    name: events.channelComparisonFailed,
    properties: {
      ...properties(attempt, ms),
      repeated_click: attempt.repeatedClick,
      failure_reason: reason,
    },
  };
}
