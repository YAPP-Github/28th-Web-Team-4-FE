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
import { CompareResultErrorState } from './compare-result-query-states';
import { CompareResultSubHeaderInfoPopover } from './compare-result-sub-header-info-popover';
import { CompareResultSaveButton } from './compare-result-save-button';
import { CompareResultLayout } from './compare-result-layout';
import { CompareResultChannelCardSkeleton, CompareResultSkeleton } from './compare-result-skeleton';

function CompareResultPageContent(): JSX.Element {
  const { channelIds, onboardingId, isValid, setChannelIds } =
    useChannelComparisonResultQueryState();

  if (!isValid) {
    return <CompareResultSkeleton />;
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
  const sessionQuery = useAuthSession();
  const authSession = sessionQuery.data;
  const authScope = authSession && (authSession.authenticated ? 'member' : 'guest');
  const comparisonQuery = useChannelComparison(
    {
      channelIds,
      onboardingId,
    },
    authScope ?? null,
  );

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

  if (sessionQuery.isError && !authSession) {
    return (
      <CompareResultErrorState
        onRetry={() => void sessionQuery.refetch()}
        onReselectChannels={() => router.push('/compare')}
      />
    );
  }

  if (!authSession || comparisonQuery.isPending) {
    return <CompareResultSkeleton />;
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

  const changing = comparisonQuery.isPlaceholderData;
  const picker =
    channelIds.length === 2 && displayedChannels.length === 2 ? (
      <CompareResultChannelPickerContainer
        channelIds={channelIds}
        onboardingId={onboardingId}
        onSelectChannel={addChannel}
      />
    ) : null;

  return (
    <CompareResultLayout
      loading={changing ? 'changing' : undefined}
      info={
        !isGuest && onboardingId && displayedChannels.length > 0 ? (
          <CompareResultSubHeaderInfoPopover
            basis={{ channelId: displayedChannels[0].id, onboardingId }}
          />
        ) : undefined
      }
      action={
        <CompareResultSaveButton
          channelIds={channelIds}
          disabled={changing}
          isGuest={isGuest}
          onboardingId={onboardingId}
        />
      }
    >
      <CompareResultChannelCards
        addChannelSlot={changing ? <CompareResultChannelCardSkeleton /> : picker}
        channels={channelCards}
        removeDisabled={changing}
        onRemoveChannel={removeChannel}
      />
      <CompareResultGuestLock loginHref={loginHref} locked={isGuest}>
        <CompareResultChannelPerformance
          channels={displayedChannels}
          budgetBasis={onboardingId || isGuest ? 'onboarding' : 'default'}
        />
      </CompareResultGuestLock>
      <CompareResultGuestLock loginHref={loginHref} locked={isGuest}>
        <CompareResultChannelDetailsTable channels={displayedChannels} />
      </CompareResultGuestLock>
      <CompareResultChannelCost channels={displayedChannels} />
      <CompareResultChannelInsightsDqa channels={displayedChannels} />
    </CompareResultLayout>
  );
}

export function CompareResultPage(): JSX.Element {
  return (
    <Suspense fallback={<CompareResultSkeleton />}>
      <CompareResultPageContent />
    </Suspense>
  );
}
