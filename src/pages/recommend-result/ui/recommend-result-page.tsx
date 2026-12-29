'use client';

import { useState, type JSX, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { captureAnalyticsEvent } from '@/shared/lib/analytics/capture';
import { useVisibleContent } from '@/shared/lib/analytics/use-visible-content';
import NumberFlow from '@number-flow/react';
import { useReducedMotion } from 'motion/react';

import { useRecommendOnboardingStore } from '@/features/ad-onboarding';
import { CHANNEL_SELECTION_LIMIT_MESSAGE } from '@/features/channel-selection';
import { ComparisonLink } from '@/features/channel-comparison';
import { useAuthSession } from '@/features/auth/session';
import { ChannelDetailContentSkeleton, openChannelDetailModal } from '@/features/channel-detail';
import { useRecommendations } from '@/pages/recommend-result/api/use-recommendations';
import {
  MAX_COMPARISON_CHANNELS,
  toggleComparisonChannel,
} from '@/pages/recommend-result/model/comparison-selection';
import { getRecommendedChannelDetailHeader } from '@/pages/recommend-result/model/recommended-channel-details';
import {
  recommendedChannels,
  type RecommendedChannel,
} from '@/pages/recommend-result/model/recommended-channels';
import { Flex } from '@/shared/ui/layout/flex';
import { Stack } from '@/shared/ui/layout/stack';
import { VStack } from '@/shared/ui/layout/v-stack';
import { showWarningToast } from '@/shared/ui/toast';

import { RecommendedChannelCarousel } from './recommended-channel-carousel';
import { RecommendResultSaveAction } from './recommend-result-save-action';
import { RecommendResultSubHeader } from './recommend-result-sub-header';
import { RecommendResultTutorialGate } from './recommend-result-tutorial-gate';

type RecommendResultPageProps = {
  channels?: readonly RecommendedChannel[];
  headerAction: ReactNode;
  isGuest?: boolean;
  onboardingId?: string;
  serviceName?: string;
  headerTitle?: string;
  headerDescription?: string;
  analyticsSource?: 'recommendation' | 'saved_result';
  analyticsViewKey?: string;
  /** 저장된 결과처럼 조회만 하는 화면. 비교할 채널 선택과 비교하기 CTA를 제공하지 않는다. */
  readOnly?: boolean;
};

type RecommendResultWithRecommendationsProps = {
  isGuest: boolean;
  onboardingId: string;
};

const NUMBER_FLOW_EASE_OUT_CUBIC = 'cubic-bezier(0.215, 0.61, 0.355, 1)';
const COMPARISON_LIMIT_TOAST_ID = 'recommend-comparison-limit';
const COMPARISON_EVENTS = {
  added: 'recommendation_compare_add',
  removed: 'recommendation_compare_remove',
  'max-reached': 'recommendation_compare_limit_reach',
} as const;

export function RecommendResultPage({
  channels = recommendedChannels,
  headerAction,
  isGuest = false,
  onboardingId,
  serviceName: serviceNameOverride,
  headerTitle,
  headerDescription,
  analyticsSource,
  analyticsViewKey,
  readOnly = false,
}: RecommendResultPageProps): JSX.Element {
  const { data: session } = useAuthSession();
  const authScope = session && (session.authenticated ? 'member' : 'guest');
  const shouldReduceMotion = useReducedMotion();
  const queryClient = useQueryClient();
  const visibleRef = useVisibleContent(
    () => {
      if (analyticsSource === 'recommendation') {
        captureAnalyticsEvent(queryClient, {
          name: 'recommendation_view',
          properties: {
            result_count: channels.length,
            is_logged_in: !isGuest,
            entry_point: 'recommendation',
          },
        });
      }
    },
    `${analyticsSource ?? 'none'}:${analyticsViewKey ?? ''}`,
  );
  const onboardingServiceName = useRecommendOnboardingStore(
    (state) => state.answer?.serviceName ?? '채소집',
  );
  const serviceName = serviceNameOverride ?? onboardingServiceName;
  const [selectedChannelIds, setSelectedChannelIds] = useState<readonly string[]>([]);

  const handleToggleSelection = (channelId: string): void => {
    const change = toggleComparisonChannel(selectedChannelIds, channelId);

    if (analyticsSource) {
      const rank = channels.findIndex((channel) => channel.id === channelId) + 1;
      if (rank > 0) {
        captureAnalyticsEvent(queryClient, {
          name: COMPARISON_EVENTS[change.result],
          properties: {
            channel_id: channelId,
            rank,
            selected_count: change.ids.length,
            entry_point: analyticsSource,
            is_logged_in: !isGuest,
          },
        });
      }
    }
    if (change.result === 'max-reached') {
      showWarningToast(CHANNEL_SELECTION_LIMIT_MESSAGE, {
        id: COMPARISON_LIMIT_TOAST_ID,
      });
      return;
    }

    setSelectedChannelIds(change.ids);
  };

  const handleOpenDetail = (channel: RecommendedChannel): void => {
    openChannelDetailModal({
      channel: getRecommendedChannelDetailHeader(channel),
      onboardingId,
      fallback: <ChannelDetailContentSkeleton />,
      ...(analyticsSource && {
        analytics: {
          entryPoint: analyticsSource,
          rank: channels.findIndex((item) => item.id === channel.id) + 1,
          isLoggedIn: !isGuest,
        },
      }),
    });
  };

  return (
    <VStack as="main" className="bg-surface-background-default flex-1">
      <div ref={visibleRef} className="w-full">
        <RecommendResultSubHeader
          serviceName={serviceName}
          title={headerTitle}
          description={headerDescription}
          action={headerAction}
        />
      </div>
      <Flex className="px-016 pb-040 sm:px-032 lg:px-064 w-full justify-center pt-[60px] xl:px-0">
        <Stack className="gap-040 w-full max-w-[1200px]">
          <RecommendedChannelCarousel
            channels={channels}
            startDelay={0.14}
            selectedChannelIds={selectedChannelIds}
            isGuest={isGuest}
            onOpenDetail={handleOpenDetail}
            onToggleSelection={readOnly ? undefined : handleToggleSelection}
          />
          {!readOnly && (
            <ComparisonLink
              authScope={authScope ?? null}
              entryPoint="recommend"
              channelIds={selectedChannelIds}
              onboardingId={onboardingId}
              label={`추천받은 채널로 비교하기 (${selectedChannelIds.length}/${MAX_COMPARISON_CHANNELS})`}
            >
              추천받은 채널로 비교하기 (
              <NumberFlow
                value={selectedChannelIds.length}
                trend={0}
                animated={!shouldReduceMotion}
                transformTiming={{ duration: 180, easing: NUMBER_FLOW_EASE_OUT_CUBIC }}
                opacityTiming={{ duration: 150, easing: NUMBER_FLOW_EASE_OUT_CUBIC }}
              />
              /{MAX_COMPARISON_CHANNELS})
            </ComparisonLink>
          )}
        </Stack>
      </Flex>
    </VStack>
  );
}

export function RecommendResultWithRecommendations({
  isGuest,
  onboardingId,
}: RecommendResultWithRecommendationsProps): JSX.Element {
  const serviceName = useRecommendOnboardingStore((state) => state.answer?.serviceName ?? '채소집');
  const recommendationsQuery = useRecommendations(onboardingId);
  const [activeOnboardingId, setActiveOnboardingId] = useState(onboardingId);

  return (
    <>
      <RecommendResultTutorialGate />
      <RecommendResultPage
        channels={recommendationsQuery.data}
        headerAction={
          <RecommendResultSaveAction
            channelCount={recommendationsQuery.data.length}
            isGuest={isGuest}
            onboardingId={activeOnboardingId}
            onOnboardingIdChange={setActiveOnboardingId}
            serviceName={serviceName}
          />
        }
        isGuest={isGuest}
        analyticsSource="recommendation"
        analyticsViewKey={onboardingId}
        onboardingId={activeOnboardingId}
      />
    </>
  );
}
