import type { QueryClient } from '@tanstack/react-query';

import { captureAnalyticsEvent } from '@/shared/lib/analytics/capture';
import { ANALYTICS_EVENTS } from '@/shared/lib/analytics/events';
import {
  captureComparisonEvent,
  createComparisonFailedEvent,
  createComparisonFeedbackShownEvent,
  createComparisonRenderedEvent,
  createComparisonRouteEnteredEvent,
  createComparisonStartedEvent,
  type AttemptMetrics,
  type ComparisonEntryPoint,
  type ComparisonFailureReason,
} from './analytics';

export type ChannelComparisonInput = {
  channelIds: readonly string[];
  onboardingId: string | null;
};

function comparisonTarget({ channelIds, onboardingId }: ChannelComparisonInput) {
  return JSON.stringify([channelIds, onboardingId]);
}

type ComparisonAttempt = AttemptMetrics & {
  startedAt: number;
  targetKey: string;
  routeEntered: boolean;
  feedbackShown: boolean;
};

const VARIANT = 'before';
const attempts = new WeakMap<QueryClient, ComparisonAttempt>();

export function currentAttempt(client: QueryClient) {
  return attempts.get(client);
}

function finish(
  client: QueryClient,
  attempt: ComparisonAttempt,
  ms: number,
  reason?: ComparisonFailureReason,
) {
  if (currentAttempt(client) !== attempt) {
    return;
  }
  attempts.delete(client);
  captureComparisonEvent(
    client,
    reason
      ? createComparisonFailedEvent(attempt, ms, reason)
      : createComparisonRenderedEvent(attempt, ms),
  );
}

function active(client: QueryClient, id?: string, now = performance.now()) {
  const attempt = currentAttempt(client);
  if (!attempt || (id !== undefined && attempt.attemptId !== id)) {
    return;
  }
  const elapsed = now - attempt.startedAt;
  return { attempt, ms: Math.max(0, Math.round(elapsed)) };
}

export function startComparisonAttempt(
  client: QueryClient,
  input: ChannelComparisonInput,
  entryPoint: ComparisonEntryPoint,
  startedAt: number,
) {
  const targetKey = comparisonTarget(input);
  const pending = active(client, undefined, startedAt);
  if (pending) {
    const { attempt, ms } = pending;
    if (attempt.entryPoint === entryPoint && attempt.targetKey === targetKey) {
      attempt.repeatedClick = true;
      return attempt.attemptId;
    }
    finish(client, attempt, ms, 'cancelled');
  }

  // UUID 발급이 불가능해도 기존 GA 시작 이벤트와 이동은 유지한다.
  let attemptId: string;
  try {
    attemptId = crypto.randomUUID();
  } catch {
    captureAnalyticsEvent(client, {
      name: ANALYTICS_EVENTS.channelComparisonStarted,
      properties: { selected_channel_count: input.channelIds.length },
    });
    return;
  }

  const attempt: ComparisonAttempt = {
    attemptId,
    entryPoint,
    variant: VARIANT,
    selectedChannelCount: input.channelIds.length,
    startedAt,
    targetKey,
    routeEntered: false,
    feedbackShown: false,
    repeatedClick: false,
  };
  attempts.set(client, attempt);
  captureComparisonEvent(client, createComparisonStartedEvent(attempt));
  return attempt.attemptId;
}

export function failComparisonAttempt(
  client: QueryClient,
  id: string,
  reason: ComparisonFailureReason,
) {
  const state = active(client, id);
  if (state) {
    finish(client, state.attempt, state.ms, reason);
  }
}

export function recordComparisonRouteEntered(client: QueryClient, input: ChannelComparisonInput) {
  const state = active(client);
  if (!state) {
    return;
  }
  const { attempt, ms } = state;
  if (attempt.targetKey !== comparisonTarget(input)) {
    finish(client, attempt, ms, 'cancelled');
    return;
  }
  if (!attempt.routeEntered) {
    attempt.routeEntered = true;
    // 같은 커밋 지점을 Lab과 배포본에서 모두 관측한다. 식별자는 기록하지 않는다.
    performance.mark?.(`comparison:route:${VARIANT}`);
    captureComparisonEvent(client, createComparisonRouteEnteredEvent(attempt, ms));
  }
  return attempt.attemptId;
}

export type ComparisonFrame = 'loading' | 'rendered' | 'api_error' | 'timeout';

// 로딩 없이 카드가 곧바로 보이면 같은 프레임 시각으로 두 이벤트를 기록한다.
export function recordComparisonFrame(client: QueryClient, id: string, frame: ComparisonFrame) {
  const state = active(client, id);
  if (!state) {
    return;
  }
  const { attempt, ms } = state;
  if (!attempt.feedbackShown) {
    attempt.feedbackShown = true;
    captureComparisonEvent(client, createComparisonFeedbackShownEvent(attempt, ms));
  }
  if (frame === 'rendered') {
    finish(client, attempt, ms);
  } else if (frame !== 'loading') {
    finish(client, attempt, ms, frame);
  }
}
