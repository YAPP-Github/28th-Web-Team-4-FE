'use client';

import type { DetailAnalytics } from '@/features/channel-detail/model/detail-analytics';
import type { JSX } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';

import { channelDetailQueryOptions } from '@/features/channel-detail/api/channel-detail-query';
import { ChannelDetailContent } from '@/features/channel-detail/ui/channel-detail-content';

export function ChannelDetailQuery({
  channelId,
  onboardingId,
  analytics,
}: {
  channelId: string;
  onboardingId?: string;
  analytics?: DetailAnalytics;
}): JSX.Element {
  const { data: channel } = useSuspenseQuery(channelDetailQueryOptions(channelId, onboardingId));

  return <ChannelDetailContent channel={channel} analytics={analytics} />;
}
