'use client';

import { Suspense, type JSX } from 'react';
import { useRouter } from 'next/navigation';

import { useAuthSession } from '@/features/auth/session';
import {
  createChannelComparisonHref,
  useChannelComparisonResultQueryState,
} from '@/features/channel-comparison';

import { useComparisonResultTracking } from '@/pages/compare/model/use-comparison-result-tracking';
import { useChannelComparison } from '@/pages/compare/api/use-channel-comparison';

import { CompareResultChannelCards } from './compare-result-channel-cards';
import { CompareResultChannelCost } from './compare-result-channel-cost';
import { CompareResultChannelDetailsTable } from './compare-result-channel-details';
import { CompareResultChannelInsightsDqa } from './compare-result-channel-insights-dqa';
import { CompareResultChannelPickerContainer } from './compare-result-channel-picker-container';
import { CompareResultChannelPerformance } from './compare-result-channel-performance';
import { CompareResultGuestLock } from './compare-result-guest-lock';
import { CompareResultErrorState, CompareResultLoadingState } from './compare-result-query-states';
import { CompareResultSaveButton } from './compare-result-save-button';
import { CompareResultSubHeader } from './compare-result-sub-header';
import { Flex } from '@/shared/ui/layout/flex';
import { Stack } from '@/shared/ui/layout/stack';

function CompareResultPageContent(): JSX.Element | null {
  const { channelIds, onboardingId, isValid, setChannelIds } =
    useChannelComparisonResultQueryState();

  if (!isValid) {
    return null;
  }

  return (
    <CompareResultWithQuery
      channelIds={channelIds}
      onboardingId={onboardingId}
      setChannelIds={setChannelIds}
    />
  );
}

type CompareResultWithQueryProps = {
  channelIds: readonly string[];
  onboardingId: string | null;
  setChannelIds: (channelIds: readonly string[]) => Promise<URLSearchParams>;
};

function CompareResultWithQuery({
  channelIds,
  onboardingId,
  setChannelIds,
}: CompareResultWithQueryProps): JSX.Element {
  const router = useRouter();
  const { data: authSession } = useAuthSession();
  const comparisonQuery = useChannelComparison({
    channelIds,
    onboardingId,
  });

  const displayedChannels = comparisonQuery.data?.filter(({ id }) => channelIds.includes(id)) ?? [];
  useComparisonResultTracking({
    channelIds,
    onboardingId,
    query: comparisonQuery,
    displayedChannels,
  });

  const removeChannel = (channelId: string) => {
    if (channelIds.length !== 3) {
      return;
    }

    void setChannelIds(channelIds.filter((id) => id !== channelId));
  };

  const addChannel = (channelId: string) => {
    void setChannelIds([...channelIds, channelId]);
  };

  if (comparisonQuery.isPending) {
    return <CompareResultLoadingState />;
  }

  if (comparisonQuery.isError) {
    return (
      <CompareResultErrorState
        onRetry={() => void comparisonQuery.refetch()}
        onReselectChannels={() => router.push('/compare')}
      />
    );
  }

  const isGuest = authSession?.authenticated === false;
  const channelCards = isGuest
    ? displayedChannels.map((channel) => ({ ...channel, matchRate: null }))
    : displayedChannels;
  const loginHref = `/login?returnTo=${encodeURIComponent(
    createChannelComparisonHref(channelIds, { onboardingId: onboardingId ?? undefined }),
  )}`;

  return (
    <Stack
      as="main"
      aria-busy={comparisonQuery.isPlaceholderData}
      className="bg-surface-low min-h-0 flex-1 overflow-hidden"
    >
      <CompareResultSubHeader
        action={
          <CompareResultSaveButton
            channelIds={channelIds}
            isGuest={isGuest}
            onboardingId={onboardingId}
          />
        }
      />
      <Flex className="px-016 sm:px-032 min-h-0 w-full flex-1 justify-center overflow-y-auto overscroll-y-contain lg:px-120">
        <Stack className="gap-020 pt-040 pb-072 w-full max-w-[792px] self-start">
          {comparisonQuery.isPlaceholderData ? (
            <span role="status" className="sr-only">
              변경된 채널의 비교 결과를 불러오는 중이에요
            </span>
          ) : null}
          <CompareResultChannelCards
            addChannelSlot={
              !comparisonQuery.isPlaceholderData &&
              channelIds.length === 2 &&
              displayedChannels.length === 2 ? (
                <CompareResultChannelPickerContainer
                  channelIds={channelIds}
                  onboardingId={onboardingId}
                  onSelectChannel={addChannel}
                />
              ) : null
            }
            channels={channelCards}
            removeDisabled={comparisonQuery.isPlaceholderData}
            onRemoveChannel={removeChannel}
          />
          <CompareResultGuestLock loginHref={loginHref} locked={isGuest}>
            <CompareResultChannelPerformance channels={displayedChannels} />
          </CompareResultGuestLock>
          <CompareResultGuestLock loginHref={loginHref} locked={isGuest}>
            <CompareResultChannelDetailsTable channels={displayedChannels} />
          </CompareResultGuestLock>
          <CompareResultChannelCost channels={displayedChannels} />
          <CompareResultChannelInsightsDqa channels={displayedChannels} />
        </Stack>
      </Flex>
    </Stack>
  );
}

export function CompareResultPage(): JSX.Element {
  return (
    <Suspense>
      <CompareResultPageContent />
    </Suspense>
  );
}
