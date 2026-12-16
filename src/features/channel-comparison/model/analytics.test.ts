import {
  createComparisonStartedEvent,
  createComparisonRouteEnteredEvent,
  createComparisonFeedbackShownEvent,
  createComparisonRenderedEvent,
  createComparisonFailedEvent,
} from './analytics';

it('시도 상태에서 허용한 속성만 가져와 대시보드 계약에 맞춘다', () => {
  const attempt = Object.freeze({
    attemptId: 'uuid',
    entryPoint: 'recommend',
    variant: 'before',
    selectedChannelCount: 3,
    startedAt: 1700,
    repeatedClick: true,
    targetKey: 'private-key',
    onboardingId: 'secret',
    channelIds: ['private'],
  } as const);
  const common = {
    attempt_id: 'uuid',
    entry_point: 'recommend',
    variant: 'before',
  };
  expect(createComparisonStartedEvent(attempt)).toEqual({
    name: 'channel_comparison_started',
    properties: { ...common, duration_ms: 0, selected_channel_count: 3 },
  });
  expect(createComparisonRouteEnteredEvent(attempt, 250)).toEqual({
    name: 'channel_comparison_route_entered',
    properties: { ...common, duration_ms: 250 },
  });
  expect(createComparisonFeedbackShownEvent(attempt, 266)).toEqual({
    name: 'channel_comparison_feedback_shown',
    properties: { ...common, duration_ms: 266 },
  });
  expect(createComparisonRenderedEvent(attempt, 4485)).toEqual({
    name: 'channel_comparison_rendered',
    properties: { ...common, duration_ms: 4485, repeated_click: true },
  });
  expect(createComparisonFailedEvent(attempt, 1200, 'api_error')).toEqual({
    name: 'channel_comparison_failed',
    properties: { ...common, duration_ms: 1200, repeated_click: true, failure_reason: 'api_error' },
  });
});
