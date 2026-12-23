import { queryOptions, type QueryClient } from '@tanstack/react-query';

import { getChannelComparisonOptions } from '@/shared/api/generated/@tanstack/react-query.gen';
import type { ChannelComparisonInput } from '@/features/channel-comparison/model/channel-comparison-query';

export type ComparisonAuthScope = 'guest' | 'member';

export function channelComparisonQueryOptions(
  { channelIds, onboardingId }: ChannelComparisonInput,
  authScope: ComparisonAuthScope | null,
) {
  const options = getChannelComparisonOptions({
    query: {
      channelIds: [...channelIds],
      ...(onboardingId === null ? {} : { onboardingId }),
    },
  });
  return queryOptions({
    ...options,
    queryKey: [{ ...options.queryKey[0], tags: [authScope ?? 'unknown'] }],
    meta: { sessionScoped: authScope === 'member' },
  });
}

export async function prefetchChannelComparison(
  client: QueryClient,
  input: ChannelComparisonInput,
  authScope: ComparisonAuthScope,
) {
  const options = channelComparisonQueryOptions(input, authScope);
  const { queryFn } = options;
  if (typeof queryFn !== 'function') {
    return;
  }

  // 화면이 잠시 구독을 해제해도 클릭으로 시작한 요청은 유지한다.
  // 세션 전환으로 쿼리가 제거되면 prefetch가 종료되므로 남은 요청도 중단한다.
  const controller = new AbortController();
  try {
    await client.prefetchQuery({
      ...options,
      queryFn: ({ queryKey, meta }) =>
        queryFn({ client, queryKey, meta, signal: controller.signal }),
      // prefetchQuery는 기본 재시도가 없어 브라우저 useQuery의 정책과 맞춘다.
      retry: client.defaultQueryOptions(options).retry ?? 3,
    });
  } finally {
    controller.abort();
  }
}
