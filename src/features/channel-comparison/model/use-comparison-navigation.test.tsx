import { StrictMode, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { configureAnalyticsCapture } from '@/shared/lib/analytics/capture';
import { useComparisonNavigation } from './use-comparison-navigation';
import { currentAttempt } from './comparison-attempt';

const push = vi.hoisted(() => vi.fn<(href: string) => void>());
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

const ids = ['alpha', 'beta', 'gamma'];
function setup() {
  const client = new QueryClient();
  const events: { name: string; properties: Record<string, unknown> }[] = [];
  configureAnalyticsCapture(client, (event) => events.push(event));
  const { result, unmount } = renderHook(() => useComparisonNavigation('compare'), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <StrictMode>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </StrictMode>
    ),
  });
  return { client, events, unmount, navigate: result.current };
}

afterEach(() => {
  push.mockReset();
  vi.restoreAllMocks();
});

it('유효하지 않은 선택은 무시하고 활성 시도 중 연타는 기존 push를 유지한다', () => {
  const { navigate, events } = setup();
  navigate(ids.slice(1));
  expect(events).toHaveLength(0);
  navigate(ids);
  navigate(ids);
  expect(push).toHaveBeenCalledTimes(2);
  expect(events).toHaveLength(1);
  window.dispatchEvent(new Event('pagehide'));
  window.dispatchEvent(new Event('popstate'));
  expect(events).toHaveLength(2);
  expect(events[1].properties).toMatchObject({
    failure_reason: 'cancelled',
    repeated_click: true,
    attempt_id: events[0].properties?.attempt_id,
  });
});

it('UUID를 발급할 수 없어도 기존 URL로 이동한다', () => {
  const { client, navigate, events } = setup();
  vi.spyOn(crypto, 'randomUUID').mockImplementation(() => {
    throw new Error('unavailable');
  });
  navigate(ids);
  expect(push).toHaveBeenCalledExactlyOnceWith('/compare/result?channels=alpha,beta,gamma');
  expect(currentAttempt(client)).toBeUndefined();
  expect(events).toEqual([
    { name: 'channel_comparison_started', properties: { selected_channel_count: 3 } },
  ]);
});

it('동기 라우팅 예외는 원문 없이 분류하고 후속 시도를 허용한다', () => {
  const { navigate, events } = setup();
  push.mockImplementationOnce(() => {
    throw new Error('private');
  });
  expect(() => navigate(ids)).toThrow('private');
  expect(events[1].properties?.failure_reason).toBe('navigation_error');
  expect(JSON.stringify(events)).not.toContain('private');
  navigate(ids);
  expect(events[2].properties?.attempt_id).not.toBe(events[0].properties?.attempt_id);
  window.dispatchEvent(new Event('pagehide'));
});

function leaveFor(path: string) {
  const { navigate, events, unmount, client } = setup();
  const original = window.location.href;
  try {
    navigate(ids);
    window.history.replaceState(null, '', path);
    unmount();
    return { events, client };
  } finally {
    window.history.replaceState(null, '', original);
  }
}

it('결과 화면으로 이동하면 첫 시도를 유지한다', () => {
  const { events, client } = leaveFor('/compare/result');
  expect(events).toHaveLength(1);
  expect(currentAttempt(client)?.attemptId).toBe(events[0].properties?.attempt_id);
});

it('다른 화면으로 이동하면 시도를 취소한다', () => {
  const { events, client } = leaveFor('/home');
  expect(events[1].properties?.failure_reason).toBe('cancelled');
  expect(currentAttempt(client)).toBeUndefined();
});
