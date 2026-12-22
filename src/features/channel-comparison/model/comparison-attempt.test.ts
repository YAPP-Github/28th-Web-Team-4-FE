import { QueryClient } from '@tanstack/react-query';
import { configureAnalyticsCapture } from '@/shared/lib/analytics/capture';
import {
  startComparisonAttempt,
  failComparisonAttempt,
  recordComparisonRouteEntered,
  recordComparisonFrame,
  currentAttempt,
} from './comparison-attempt';

const input = { channelIds: ['a', 'b', 'c'], onboardingId: null };
function setup() {
  const client = new QueryClient();
  const events: { name: string; properties: Record<string, unknown> }[] = [];
  configureAnalyticsCapture(client, (event) => events.push(event));
  const start = () => startComparisonAttempt(client, input, 'compare', performance.now());
  const id = start();
  if (!id) {
    throw new Error('비교 시도를 시작하지 못했습니다.');
  }
  return { client, events, start, id };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  vi.useRealTimers();
});

it('중복 effect에도 최초 클릭부터 같은 시도로 한 번만 종료한다', () => {
  const { client, events, id } = setup();
  vi.advanceTimersByTime(787);
  vi.advanceTimersByTime(1038);
  for (let i = 0; i < 2; i++) {
    expect(recordComparisonRouteEntered(client, input)).toBe(id);
    recordComparisonFrame(client, id, 'loading');
  }
  vi.advanceTimersByTime(2660);
  recordComparisonFrame(client, id, 'rendered');
  recordComparisonFrame(client, id, 'rendered');
  failComparisonAttempt(client, id, 'cancelled');
  vi.advanceTimersByTime(40000);
  expect(events.map((e) => e.name)).toEqual([
    'channel_comparison_started',
    'channel_comparison_route_entered',
    'channel_comparison_feedback_shown',
    'channel_comparison_rendered',
  ]);
  expect(events.map((e) => e.properties?.duration_ms)).toEqual([0, 1825, 1825, 4485]);
  expect(events.every((e) => e.properties?.attempt_id === id)).toBe(true);
  expect(currentAttempt(client)).toBeUndefined();
  expect(client.getQueryCache().getAll()).toHaveLength(0);
});

it.each([15000, 30000, 35000])(
  '%dms 후 카드가 처음 표시되면 같은 시각에 피드백과 완료를 기록한다',
  (ms) => {
    const { client, events, id } = setup();
    vi.advanceTimersByTime(10000);
    expect(currentAttempt(client)?.attemptId).toBe(id);
    vi.advanceTimersByTime(ms - 10000);
    recordComparisonRouteEntered(client, input);
    recordComparisonFrame(client, id, 'rendered');
    expect(events.slice(-2).map((e) => e.properties?.duration_ms)).toEqual([ms, ms]);
    expect(events.at(-1)?.name).toBe('channel_comparison_rendered');
  },
);

it('장시간 대기 중인 시도는 종료하지 않고 실제 요청 시간 초과를 기록한다', () => {
  const { client, events, id } = setup();
  vi.advanceTimersByTime(35000);
  expect(currentAttempt(client)?.attemptId).toBe(id);
  expect(events).toHaveLength(1);
  recordComparisonFrame(client, id, 'timeout');
  expect(events.at(-1)?.properties).toMatchObject({
    duration_ms: 35000,
    failure_reason: 'timeout',
  });
  expect(currentAttempt(client)).toBeUndefined();
});

it.each(['api_error', 'navigation_error', 'cancelled'] as const)(
  '%s 후 늦은 응답이 재시도를 종료하지 않는다',
  (reason) => {
    const { client, events, start, id } = setup();
    vi.advanceTimersByTime(1000);
    failComparisonAttempt(client, id, reason);
    const next = start();
    expect(next).not.toBe(id);
    vi.advanceTimersByTime(29000);
    recordComparisonFrame(client, id, 'rendered');
    failComparisonAttempt(client, id, 'api_error');
    expect(currentAttempt(client)?.attemptId).toBe(next);
    expect(events).toHaveLength(3);
    expect(events[1].properties?.failure_reason).toBe(reason);
  },
);

it('다른 대상으로 이동하면 이전 시도를 취소하고 새 시도를 만든다', () => {
  const { client, events, id } = setup();
  const next = startComparisonAttempt(
    client,
    { ...input, onboardingId: 'other' },
    'recommend',
    performance.now(),
  );
  expect(next).not.toBe(id);
  expect(events[1].properties).toMatchObject({ attempt_id: id, failure_reason: 'cancelled' });
  expect(events[2].properties).toMatchObject({ attempt_id: next, entry_point: 'recommend' });
});

it('같은 대상으로 새 이동이 시작되면 이전 시도를 취소하고 새 시도를 기록한다', () => {
  const { client, events, id, start } = setup();
  const next = start();
  expect(next).not.toBe(id);
  expect(events[1].properties).toMatchObject({ attempt_id: id, failure_reason: 'cancelled' });
  expect(events[2].properties).toMatchObject({ attempt_id: next });
  expect(currentAttempt(client)?.attemptId).toBe(next);
});

it('직접 진입과 쿼리 불일치 시 결과 표시를 집계하지 않는다', () => {
  expect(recordComparisonRouteEntered(new QueryClient(), input)).toBeUndefined();
  const { client, events } = setup();
  expect(
    recordComparisonRouteEntered(client, { ...input, channelIds: ['a', 'b'] }),
  ).toBeUndefined();
  expect(events.at(-1)?.properties?.failure_reason).toBe('cancelled');
});
