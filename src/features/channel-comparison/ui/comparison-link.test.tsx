import { StrictMode, type ComponentProps } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type Link from 'next/link';
import { configureAnalyticsCapture } from '@/shared/lib/analytics/capture';
import { currentAttempt } from '@/features/channel-comparison/model/comparison-attempt';
import { ComparisonLink } from './comparison-link';

const router = vi.hoisted(() => ({
  pending: false,
  navigate: vi.fn<(href: string, prefetch: ComponentProps<typeof Link>['prefetch']) => void>(),
}));

vi.mock('next/link', () => ({
  useLinkStatus: () => ({ pending: router.pending }),
  default: function MockLink({
    href,
    onNavigate,
    onClick,
    prefetch,
    ...props
  }: ComponentProps<typeof Link> & { href: string }) {
    return (
      <a
        {...props}
        href={href}
        onClick={(event) => {
          onClick?.(event);
          if (event.defaultPrevented) {
            return;
          }
          event.preventDefault();
          const preventDefault = vi.fn<() => void>();
          onNavigate?.({ preventDefault });
          if (!preventDefault.mock.calls.length) {
            router.pending = true;
            router.navigate(href, prefetch);
          }
        }}
      />
    );
  },
}));

const ids = ['alpha', 'beta', 'gamma'];
const href = '/compare/result?channels=alpha,beta,gamma';
function setup(selection = ids) {
  const client = new QueryClient();
  const events: { name: string; properties: Record<string, unknown> }[] = [];
  configureAnalyticsCapture(client, (event) => events.push(event));
  const view = (channelIds: string[]) => (
    <StrictMode>
      <QueryClientProvider client={client}>
        <ComparisonLink channelIds={channelIds} entryPoint="compare" label="비교하기">
          비교하기
        </ComparisonLink>
      </QueryClientProvider>
    </StrictMode>
  );
  const { rerender, unmount } = render(view(selection));
  return { client, events, unmount, update: (next = ids) => rerender(view(next)) };
}

afterEach(() => {
  router.pending = false;
  router.navigate.mockReset();
  vi.restoreAllMocks();
});

it('3개 미만이거나 중복된 선택에는 링크를 노출하지 않는다', () => {
  const { update, events } = setup([]);
  for (const next of [[], ['a'], ['a', 'b'], ['a', 'b', 'a']]) {
    update(next);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByRole('button')).toBeDisabled();
  }
  expect(events).toHaveLength(0);
});

it('이동 상태를 표시하고 뒤로 가면 다시 시도할 수 있다', () => {
  const { events, update } = setup();
  const link = screen.getByRole('link');
  fireEvent.click(link);
  update();
  expect(link).toHaveAccessibleName('비교 결과로 이동 중...');
  expect(screen.getByText('비교 결과로 이동 중...')).toHaveAttribute('aria-busy', 'true');
  expect(link).toHaveAttribute('href', href);
  expect(router.navigate).toHaveBeenCalledExactlyOnceWith(href, undefined);
  expect(events.map((e) => e.name)).toEqual(['channel_comparison_started']);
  router.pending = false;
  act(() => {
    window.dispatchEvent(new Event('popstate'));
  });
  update(ids.slice(1));
  expect(screen.getByRole('button')).toBeDisabled();
  expect(events[1].properties).toMatchObject({
    failure_reason: 'cancelled',
    variant: 'route_prefetch',
    attempt_id: events[0].properties.attempt_id,
  });
  update(['beta', 'gamma', 'delta']);
  fireEvent.click(screen.getByRole('link'));
  expect(router.navigate).toHaveBeenLastCalledWith(
    '/compare/result?channels=beta,gamma,delta',
    undefined,
  );
  expect(events[2].properties.attempt_id).not.toBe(events[0].properties.attempt_id);
});

it('이동이 중단되어 pending이 풀리면 재시도할 수 있다', () => {
  const { update } = setup();
  fireEvent.click(screen.getByRole('link'));
  router.pending = false;
  update();
  const link = screen.getByRole('link', { name: '비교하기' });
  expect(link.querySelector('[aria-busy=true]')).toBeNull();
  fireEvent.click(link);
  expect(router.navigate).toHaveBeenCalledTimes(2);
});

it('이동 중 다시 클릭하면 새 이동을 허용하고 이전 시도를 종료한다', () => {
  const { events, update } = setup();
  const link = screen.getByRole('link');
  fireEvent.click(link);
  update();
  fireEvent.click(link);
  expect(router.navigate).toHaveBeenCalledTimes(2);
  expect(events.map((event) => event.name)).toEqual([
    'channel_comparison_started',
    'channel_comparison_failed',
    'channel_comparison_started',
  ]);
  expect(events[1].properties.failure_reason).toBe('cancelled');
  expect(events[2].properties.attempt_id).not.toBe(events[0].properties.attempt_id);
  expect(events[1].properties).not.toHaveProperty('repeated_click');
});

it('UUID를 발급할 수 없어도 이동과 기존 시작 이벤트를 유지한다', () => {
  const { client, events } = setup();
  vi.spyOn(crypto, 'randomUUID').mockImplementation(() => {
    throw new Error('unavailable');
  });
  const link = screen.getByRole('link');
  fireEvent.click(link);
  expect(router.navigate).toHaveBeenCalledExactlyOnceWith(href, undefined);
  expect(currentAttempt(client)).toBeUndefined();
  expect(events).toEqual([
    { name: 'channel_comparison_started', properties: { selected_channel_count: 3 } },
  ]);
});

function leaveFor(path: string) {
  const { events, unmount, client } = setup();
  const original = window.location.href;
  try {
    fireEvent.click(screen.getByRole('link'));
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
  expect(currentAttempt(client)?.attemptId).toBe(events[0].properties.attempt_id);
});

it('다른 화면으로 이동하면 시도를 취소한다', () => {
  const { events, client } = leaveFor('/home');
  expect(events[1].properties.failure_reason).toBe('cancelled');
  expect(currentAttempt(client)).toBeUndefined();
});
