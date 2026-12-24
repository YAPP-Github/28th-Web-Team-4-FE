'use client';

import type { JSX } from 'react';

import { ComparisonLink } from '@/features/channel-comparison';
import { useAuthSession } from '@/features/auth/session';
import {
  CHANNEL_SELECTION_LIMIT_MESSAGE,
  ChannelSelectionScreen,
} from '@/features/channel-selection';
import { ChannelDetailContentSkeleton, openChannelDetailModal } from '@/features/channel-detail';

const COMPARE_SELECTION_LIMIT_TOAST = {
  id: 'compare-selection-limit',
  message: CHANNEL_SELECTION_LIMIT_MESSAGE,
} as const;

export function CompareChannelSelection(): JSX.Element {
  const { data: session } = useAuthSession();
  const authScope = session && (session.authenticated ? 'member' : 'guest');
  return (
    <ChannelSelectionScreen
      title="비교할 채널을 선택해 주세요"
      submitLabel="선택한 채널 비교하기"
      renderSubmit={(channelIds, label, content) => (
        <ComparisonLink
          authScope={authScope ?? null}
          entryPoint="compare"
          channelIds={channelIds}
          label={label}
        >
          {content}
        </ComparisonLink>
      )}
      variant="comparison"
      limitToast={COMPARE_SELECTION_LIMIT_TOAST}
      onViewDetail={(channel) => {
        openChannelDetailModal({
          channel,
          fallback: <ChannelDetailContentSkeleton />,
        });
      }}
    />
  );
}
