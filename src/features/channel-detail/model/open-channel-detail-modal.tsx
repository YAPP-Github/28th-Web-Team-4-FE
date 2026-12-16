import type { DetailAnalytics } from './detail-analytics';
import type { ReactNode } from 'react';
import type { ChannelDetailHeaderData } from '@/features/channel-detail/model/channel-list-item';
import { ChannelDetailQueryBoundary } from '@/features/channel-detail/ui/channel-detail-query-boundary';
import { ChannelDetailModalHeaderQuery } from '@/features/channel-detail/ui/channel-detail-modal-header-query';
import { openChannelDetailOverlay } from '@/features/channel-detail/model/open-channel-detail-overlay';

export type OpenChannelDetailModalOptions = {
  channel: ChannelDetailHeaderData;
  onboardingId?: string;
  fallback: ReactNode;
  analytics?: DetailAnalytics;
};

export function openChannelDetailModal({
  channel,
  onboardingId,
  fallback,
  analytics,
}: OpenChannelDetailModalOptions): string {
  return openChannelDetailOverlay({
    children: (
      <>
        <ChannelDetailModalHeaderQuery channel={channel} onboardingId={onboardingId} />
        <ChannelDetailQueryBoundary
          channelId={channel.id}
          onboardingId={onboardingId}
          fallback={fallback}
          analytics={analytics}
        />
      </>
    ),
  });
}
