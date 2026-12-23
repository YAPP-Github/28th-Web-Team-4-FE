import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import type { ChannelComparisonItemResponse } from '@/shared/api/generated';
import { server } from '@/shared/api/mocks/server';
import {
  channelComparisonQueryOptions,
  prefetchChannelComparison,
} from '@/features/channel-comparison';
import { clearUserSession } from '@/features/auth/session';

import { useChannelComparison } from './use-channel-comparison';

vi.mock('@/shared/api/hey-api', () => ({
  createClientConfig: (config?: Record<string, unknown>) => ({
    ...config,
    baseUrl: 'http://localhost',
  }),
}));

function createComparisonItem(
  channelId: string,
  overrides: Partial<ChannelComparisonItemResponse> = {},
): ChannelComparisonItemResponse {
  return {
    channelId,
    channelName: `${channelId} 채널`,
    iconUrl: null,
    audienceSummary: '20~40대',
    adFormats: ['배너'],
    targetingMethods: ['관심사'],
    minBudgetWon: 200_000,
    advantages: ['장점'],
    tags: ['태그'],
    cpcWon: 320,
    cpmWon: 4_800,
    matchRate: 90,
    estImpressions: { min: 10_000, max: 20_000 },
    estClicks: { min: 100, max: 200 },
    ...overrides,
  };
}

function comparisonResponse(items: readonly ChannelComparisonItemResponse[]) {
  return HttpResponse.json({
    success: true,
    data: { items },
    error: null,
    code: null,
  });
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });

  return { promise, resolve };
}

function createClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 60_000 },
    },
  });
}

function createWrapper(queryClient = createClient()) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

type HookProps = {
  channelIds: readonly string[];
  onboardingId: string | null;
};

describe('useChannelComparison', () => {
  const input = { channelIds: ['b', 'a', 'c'], onboardingId: null };

  it('연타와 결과 진입은 진행 중인 요청을 공유하고 재방문은 캐시를 사용한다', async () => {
    const client = createClient();
    const gate = createDeferred<void>();
    const requests: URL[] = [];
    server.use(
      http.get(/\/api\/v1\/channel-comparisons$/, async ({ request }) => {
        requests.push(new URL(request.url));
        await gate.promise;
        return comparisonResponse(input.channelIds.map((id) => createComparisonItem(id)));
      }),
    );
    const first = prefetchChannelComparison(client, input, 'guest');
    const second = prefetchChannelComparison(client, input, 'guest');
    const wrapper = createWrapper(client);
    const initial = renderHook(() => useChannelComparison(input, 'guest'), {
      wrapper,
      reactStrictMode: true,
    });
    expect(initial.result.current.isPending).toBe(true);
    gate.resolve();
    await Promise.all([first, second]);
    await waitFor(() => expect(initial.result.current.isSuccess).toBe(true));
    initial.unmount();

    await prefetchChannelComparison(client, input, 'guest');
    const revisit = renderHook(() => useChannelComparison(input, 'guest'), { wrapper });
    expect(revisit.result.current.data?.map(({ id }) => id)).toEqual(input.channelIds);
    expect(revisit.result.current.isFetching).toBe(false);
    expect(requests).toHaveLength(1);
    expect(requests[0].searchParams.getAll('channelIds')).toEqual(input.channelIds);
    expect(requests[0].searchParams.has('onboardingId')).toBe(false);
  });

  it('이동 전에 실패한 요청을 마운트 시 중복 실행하지 않고 다시 시도할 수 있다', async () => {
    const client = createClient();
    let calls = 0;
    server.use(
      http.get(/\/api\/v1\/channel-comparisons$/, () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json({ success: false }, { status: 500 })
          : comparisonResponse(input.channelIds.map((id) => createComparisonItem(id)));
      }),
    );
    await prefetchChannelComparison(client, input, 'guest');
    const { result } = renderHook(() => useChannelComparison(input, 'guest'), {
      wrapper: createWrapper(client),
    });
    expect(result.current.isError).toBe(true);
    expect(result.current.isFetching).toBe(false);
    await act(async () => {
      await result.current.refetch();
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(calls).toBe(2);
  });

  it('세션 종료 시 회원 비교 캐시와 진행 중인 요청만 정리한다', async () => {
    const client = createClient();
    const cached = channelComparisonQueryOptions(input, 'member');
    const active = { ...input, onboardingId: 'active' };
    const pending = channelComparisonQueryOptions(active, 'member');
    const started = createDeferred<AbortSignal>();
    client.setQueryData(['public'], '목록');
    server.use(
      http.get(/\/api\/v1\/channel-comparisons$/, async ({ request }) => {
        if (new URL(request.url).searchParams.has('onboardingId')) {
          started.resolve(request.signal);
          await new Promise<void>((resolve) =>
            request.signal.addEventListener('abort', () => resolve()),
          );
        }
        return comparisonResponse(input.channelIds.map((id) => createComparisonItem(id)));
      }),
    );
    await client.prefetchQuery(cached);
    const fetching = prefetchChannelComparison(client, active, 'member');
    const signal = await started.promise;
    expect(client.getQueryData(cached.queryKey)).toBeDefined();
    clearUserSession(client);
    await fetching;
    expect(signal.aborted).toBe(true);
    expect(client.getQueryState(cached.queryKey)).toBeUndefined();
    expect(client.getQueryState(pending.queryKey)).toBeUndefined();
    expect(client.getQueryData(['public'])).toBe('목록');
  });

  it('유효한 채널 ID와 선택적 onboardingId로 비교 결과를 조회한다', async () => {
    let requestedUrl: URL | undefined;

    server.use(
      http.get(/\/api\/v1\/channel-comparisons$/, ({ request }) => {
        requestedUrl = new URL(request.url);
        return comparisonResponse([
          createComparisonItem('channel-a'),
          createComparisonItem('channel-b'),
        ]);
      }),
    );

    const { result } = renderHook(
      () =>
        useChannelComparison(
          {
            channelIds: ['channel-a', 'channel-b'],
            onboardingId: 'onboarding-87',
          },
          'guest',
        ),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.data).toHaveLength(2));

    expect(requestedUrl?.searchParams.getAll('channelIds')).toEqual(['channel-a', 'channel-b']);
    expect(requestedUrl?.searchParams.get('onboardingId')).toBe('onboarding-87');
    expect(result.current.data?.map(({ id }) => id)).toEqual(['channel-a', 'channel-b']);
  });

  it('최초 요청이 끝나기 전에는 데이터 없는 pending 상태를 반환한다', () => {
    const responseGate = createDeferred<void>();

    server.use(
      http.get(/\/api\/v1\/channel-comparisons$/, async () => {
        await responseGate.promise;
        return comparisonResponse([
          createComparisonItem('channel-a'),
          createComparisonItem('channel-b'),
        ]);
      }),
    );

    const { result } = renderHook(
      () =>
        useChannelComparison(
          {
            channelIds: ['channel-a', 'channel-b'],
            onboardingId: null,
          },
          'guest',
        ),
      { wrapper: createWrapper() },
    );

    expect(result.current.isPending).toBe(true);
    expect(result.current.data).toBeUndefined();
  });

  it('최초 조회 실패 시 데이터 없는 오류 상태를 반환한다', async () => {
    server.use(
      http.get(/\/api\/v1\/channel-comparisons$/, () =>
        HttpResponse.json({ success: false }, { status: 500 }),
      ),
    );

    const { result } = renderHook(
      () =>
        useChannelComparison(
          {
            channelIds: ['channel-a', 'channel-b'],
            onboardingId: null,
          },
          'guest',
        ),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.data).toBeUndefined();
  });

  it('query key 변경 중에는 이전 성공 데이터를 유지한다', async () => {
    const nextResponseGate = createDeferred<void>();

    server.use(
      http.get(/\/api\/v1\/channel-comparisons$/, async ({ request }) => {
        const channelIds = new URL(request.url).searchParams.getAll('channelIds');

        if (channelIds.includes('channel-c')) {
          await nextResponseGate.promise;
        }

        return comparisonResponse(channelIds.map((channelId) => createComparisonItem(channelId)));
      }),
    );

    const initialProps: HookProps = {
      channelIds: ['channel-a', 'channel-b'],
      onboardingId: null,
    };
    const { result, rerender } = renderHook(
      (props: HookProps) => useChannelComparison(props, 'guest'),
      {
        initialProps,
        wrapper: createWrapper(),
      },
    );

    await waitFor(() =>
      expect(result.current.data?.map(({ id }) => id)).toEqual(['channel-a', 'channel-b']),
    );

    rerender({ ...initialProps, channelIds: ['channel-a', 'channel-c'] });

    await waitFor(() => expect(result.current.isPlaceholderData).toBe(true));
    expect(result.current.data?.map(({ id }) => id)).toEqual(['channel-a', 'channel-b']);
    expect(result.current.isPending).toBe(false);
    expect(result.current.isFetching).toBe(true);

    nextResponseGate.resolve();

    await waitFor(() =>
      expect(result.current.data?.map(({ id }) => id)).toEqual(['channel-a', 'channel-c']),
    );
    expect(result.current.isPlaceholderData).toBe(false);
  });

  it('인증 상태 변경 중에는 다른 상태의 데이터를 표시하지 않고 새로 조회한다', async () => {
    const gate = createDeferred<void>();
    let requests = 0;
    server.use(
      http.get(/\/api\/v1\/channel-comparisons$/, async () => {
        requests += 1;
        const name = requests === 1 ? '게스트' : '회원';
        if (requests === 2) {
          await gate.promise;
        }
        return comparisonResponse([createComparisonItem('a', { channelName: name })]);
      }),
    );
    const { result, rerender } = renderHook(
      ({ scope }: { scope: 'guest' | 'member' | null }) => useChannelComparison(input, scope),
      { initialProps: { scope: null as 'guest' | 'member' | null }, wrapper: createWrapper() },
    );
    expect(requests).toBe(0);
    rerender({ scope: 'guest' });
    await waitFor(() => expect(result.current.data?.[0].name).toBe('게스트'));
    rerender({ scope: null });
    expect(result.current.data).toBeUndefined();
    rerender({ scope: 'member' });
    await waitFor(() => expect(requests).toBe(2));
    expect(result.current.data).toBeUndefined();
    expect(result.current.isPlaceholderData).toBe(false);
    gate.resolve();
    await waitFor(() => expect(result.current.data?.[0].name).toBe('회원'));
    rerender({ scope: 'guest' });
    await waitFor(() => expect(result.current.data?.[0].name).toBe('게스트'));
    expect(requests).toBe(2);
  });
});
