'use client';

import { useComparisonTracking } from '@/features/channel-comparison';
import type { useChannelComparison } from '@/pages/compare/api/use-channel-comparison';
import { getErrorStatus } from '@/shared/lib/sentry/error-reporting';

type ComparisonQuery = ReturnType<typeof useChannelComparison>;

type TrackingInput = {
  channelIds: readonly string[];
  onboardingId: string | null;
  query: Pick<ComparisonQuery, 'isPending' | 'isError' | 'error' | 'isPlaceholderData'>;
  displayedChannels: readonly { id: string }[];
};

function getComparisonFrame({ query, channelIds, displayedChannels }: TrackingInput) {
  if (query.isPending) {
    return 'loading';
  }
  if (query.isError) {
    const { error } = query;
    const status = getErrorStatus(error);
    return status === 408 ||
      status === 504 ||
      (error instanceof Error && error.name === 'TimeoutError')
      ? 'timeout'
      : 'api_error';
  }
  // 채널 변경 중 남아 있는 이전 결과는 완료로 집계하지 않는다.
  if (query.isPlaceholderData) {
    return null;
  }
  const hasAllCards =
    displayedChannels.length === channelIds.length &&
    channelIds.every((id) => displayedChannels.some((channel) => channel.id === id));
  return hasAllCards ? 'rendered' : 'api_error';
}

export function useComparisonResultTracking(input: TrackingInput) {
  useComparisonTracking(input, getComparisonFrame(input));
}
