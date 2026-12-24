import { StrictMode, type ComponentProps } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type Link from 'next/link';
import { configureAnalyticsCapture } from '@/shared/lib/analytics/capture';
import { channelComparisonQueryOptions } from '@/features/channel-comparison/api/channel-comparison-query-options';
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
function setup(selection = ids, onboardingId?: string) {
  const client = new QueryClient();
  const prefetch = vi.spyOn(client, 'prefetchQuery').mockResolvedValue(undefined);
  const events: { name: string; properties: Record<string, unknown> }[] = [];
  configureAnalyticsCapture(client, (event) => events.push(event));
  const view = (channelIds: string[], currentId = onboardingId) => (
    <StrictMode>
      <QueryClientProvider client={client}>
        <ComparisonLink
          authScope="guest"
          channelIds={channelIds}
          entryPoint={currentId ? 'recommend' : 'compare'}
          onboardingId={currentId}
          label="비교하기"
        >
          비교하기
        </ComparisonLink>
      </QueryClientProvider>
    </StrictMode>
  );
  const { rerender, unmount } = render(view(selection));
  return {
    client,
    prefetch,
    events,
    unmount,
    update: (next = ids, currentId?: string) => rerender(view(next, currentId)),
  };
}

afterEach(() => {
  router.pending = false;
  router.navigate.mockReset();
  vi.restoreAllMocks();
});

it('서로 다른 채널이 2개 미만이면 링크를 노출하지 않는다', () => {
  const { update, events, prefetch } = setup([]);
  for (const next of [[], ['a'], ['a', 'a'], ['a', '']]) {
    update(next);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByRole('button')).toBeDisabled();
  }
  expect(events).toHaveLength(0);
  expect(prefetch).not.toHaveBeenCalled();
});

it('서로 다른 두 채널만 선택해도 해당 순서로 조회하고 시작 이벤트를 기록한다', () => {
  const { events, prefetch } = setup(['beta', 'alpha', 'beta']);
  const link = screen.getByRole('link');
  expect(link).toHaveAttribute('href', '/compare/result?channels=beta,alpha');
  fireEvent.click(link);
  const { queryKey } = channelComparisonQueryOptions(
    { channelIds: ['beta', 'alpha'], onboardingId: null },
    'guest',
  );
  expect(prefetch).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ queryKey }));
  expect(events[0].properties.selected_channel_count).toBe(2);
});

it('실제 이동 직전에 최신 링크와 같은 선택 순서 및 온보딩 ID로 조회를 시작한다', () => {
  const { update, prefetch } = setup(ids, 'guest');
  update(['gamma', '', 'beta', 'gamma', 'alpha'], 'member');
  const link = screen.getByRole('link');
  expect(link).toHaveAttribute(
    'href',
    '/compare/result?channels=gamma,beta,alpha&onboardingId=member',
  );
  expect(prefetch).not.toHaveBeenCalled();
  fireEvent.click(link);
  const { queryKey } = channelComparisonQueryOptions(
    {
      channelIds: ['gamma', 'beta', 'alpha'],
      onboardingId: 'member',
    },
    'guest',
  );
  expect(prefetch).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ queryKey }));
  expect(prefetch).toHaveBeenCalledBefore(router.navigate);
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
  update(ids.slice(2));
  expect(screen.getByRole('button')).toBeDisabled();
  expect(events[1].properties).toMatchObject({
    failure_reason: 'cancelled',
    variant: 'after',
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
