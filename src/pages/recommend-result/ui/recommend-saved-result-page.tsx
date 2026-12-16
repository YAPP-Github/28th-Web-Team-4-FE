'use client';

import type { JSX } from 'react';

import { useComparisonNavigation } from '@/features/channel-comparison';
import { useSavedRecommendation } from '@/pages/recommend-result/api/use-saved-recommendation';
import { mapRecommendationItemsToChannels } from '@/pages/recommend-result/model/recommended-channels';
import { useSavedResultView } from '@/shared/lib/analytics/saved-result-view';
import { Center } from '@/shared/ui/layout/center';
import { Placeholder } from '@/shared/ui/placeholder';

import { RecommendResultPage } from './recommend-result-page';

function SavedRecommendationState({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}): JSX.Element {
  return (
    <Center as="main" className="bg-surface-background-default px-016 py-040 min-h-0 flex-1">
      <Placeholder title={title} subtitle={subtitle} />
    </Center>
  );
}

/** 마이페이지에서 진입한 저장된 채널 추천 상세 화면. */
export function RecommendSavedResultPage({
  recommendationId,
}: {
  recommendationId: string;
}): JSX.Element {
  const handleCompare = useComparisonNavigation('recommend');
  const recommendationQuery = useSavedRecommendation(recommendationId);
  useSavedResultView(
    recommendationId,
    'recommendation',
    recommendationQuery.data?.data.length,
    !recommendationQuery.isPending && !recommendationQuery.isError,
  );

  if (recommendationQuery.isPending) {
    return (
      <SavedRecommendationState
        title="추천 결과를 불러오고 있어요"
        subtitle="저장된 결과를 준비하고 있습니다"
      />
    );
  }

  if (recommendationQuery.isError) {
    return (
      <SavedRecommendationState
        title="추천 결과를 불러오지 못했어요"
        subtitle="잠시 후 다시 시도해 주세요"
      />
    );
  }

  const recommendationItems = recommendationQuery.data.data;

  return (
    <RecommendResultPage
      channels={mapRecommendationItemsToChannels(recommendationItems)}
      analyticsSource="saved_result"
      headerAction={null}
      headerTitle="저장된 채널 추천 결과예요"
      headerDescription="저장 시점의 추천 결과를 보여드려요"
      onCompare={handleCompare}
      serviceName="저장된 추천 결과"
    />
  );
}
