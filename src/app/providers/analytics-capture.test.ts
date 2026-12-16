import { QueryClient } from '@tanstack/react-query';
import { captureAnalyticsEvent } from '@/shared/lib/analytics/capture';
import { setPostHogReady } from '@/shared/lib/analytics/posthog-ready';
import { connectAnalyticsCapture } from './analytics-capture';

const { posthog, ga } = vi.hoisted(() => ({
  posthog: vi.fn<(...args: unknown[]) => void>(),
  ga: vi.fn<(...args: unknown[]) => void>(),
}));
vi.mock('posthog-js', () => ({ default: { capture: posthog } }));
vi.mock('@/shared/lib/analytics/google', () => ({ sendGAEvent: ga }));
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_ANALYTICS_ENVIRONMENT', 'production');
  vi.stubEnv('NEXT_PUBLIC_GA_MEASUREMENT_ID', 'G-test');
  vi.stubGlobal('dataLayer', []);
  setPostHogReady(true);
});
afterEach(() => {
  setPostHogReady(false);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it('운영 비교 계측은 PostHog에 전송하고 GA에는 시작과 선택 개수만 전달한다', () => {
  vi.stubEnv('NODE_ENV', 'production');
  const client = new QueryClient();
  connectAnalyticsCapture(client);
  const properties = {
    attempt_id: 'uuid',
    entry_point: 'compare',
    variant: 'before',
    duration_ms: 0,
  } as const;
  const start = { ...properties, selected_channel_count: 3 };
  captureAnalyticsEvent(client, { name: 'channel_comparison_started', properties: start });
  captureAnalyticsEvent(client, { name: 'channel_comparison_route_entered', properties });
  captureAnalyticsEvent(client, { name: 'channel_comparison_feedback_shown', properties });
  captureAnalyticsEvent(client, {
    name: 'channel_comparison_rendered',
    properties: { ...properties, repeated_click: false },
  });
  expect(posthog).toHaveBeenCalledTimes(4);
  expect(posthog).toHaveBeenCalledWith('channel_comparison_started', {
    ...start,
    environment: 'production',
    event_version: 1,
    feature_area: 'comparison',
  });
  expect(ga).toHaveBeenCalledExactlyOnceWith('event', 'channel_comparison_started', {
    selected_channel_count: 3,
  });
});

it('UUID 없는 시작은 GA에만 보낸다', () => {
  vi.stubEnv('NODE_ENV', 'production');
  const client = new QueryClient();
  connectAnalyticsCapture(client);
  captureAnalyticsEvent(client, {
    name: 'channel_comparison_started',
    properties: { selected_channel_count: 3 },
  });
  expect(posthog).not.toHaveBeenCalled();
  expect(ga).toHaveBeenCalledExactlyOnceWith('event', 'channel_comparison_started', {
    selected_channel_count: 3,
  });
});

it('개발 환경에서는 실제 분석 도구를 호출하지 않는다', () => {
  vi.stubEnv('NODE_ENV', 'development');
  const client = new QueryClient();
  connectAnalyticsCapture(client);
  captureAnalyticsEvent(client, {
    name: 'channel_comparison_started',
    properties: { selected_channel_count: 3 },
  });
  expect(posthog).not.toHaveBeenCalled();
  expect(ga).not.toHaveBeenCalled();
});
