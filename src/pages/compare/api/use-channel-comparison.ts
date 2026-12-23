'use client';

import { useQuery } from '@tanstack/react-query';

import {
  channelComparisonQueryOptions,
  type ChannelComparisonInput,
  type ComparisonAuthScope,
} from '@/features/channel-comparison';
import type { GetChannelComparisonResponse } from '@/shared/api/generated';
import { mapChannelComparisonItemsToChannels } from '@/pages/compare/model/channel-comparison-adapter';

function selectChannelComparison(data: GetChannelComparisonResponse) {
  return mapChannelComparisonItemsToChannels(data.data.items);
}

export function useChannelComparison(
  input: ChannelComparisonInput,
  authScope: ComparisonAuthScope | null,
) {
  return useQuery({
    ...channelComparisonQueryOptions(input, authScope),
    enabled: authScope !== null,
    // 이동 전에 재시도까지 끝났다면 오류 화면에서 사용자가 다시 시도한다.
    retryOnMount: false,
    placeholderData: (previousData, previousQuery) =>
      authScope !== null && previousQuery?.queryKey[0]?.tags?.[0] === authScope
        ? previousData
        : undefined,
    select: selectChannelComparison,
  });
}
