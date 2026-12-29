'use client';

import { useSuspenseQuery } from '@tanstack/react-query';

import { getRecommendationsOptions } from '@/shared/api/generated/@tanstack/react-query.gen';
import type { GetRecommendationsResponse } from '@/shared/api/generated/types.gen';
import { mapRecommendationItemsToChannels } from '@/pages/recommend-result/model/recommended-channels';

function selectRecommendationChannels(data: GetRecommendationsResponse) {
  return mapRecommendationItemsToChannels(data.data);
}

/** 직접 진입 시 서버 응답을 재사용하고 오류 복구 시 같은 ID로 다시 조회한다. */
export function useRecommendations(onboardingId: string, initialData?: GetRecommendationsResponse) {
  return useSuspenseQuery({
    ...getRecommendationsOptions({ query: { onboardingId } }),
    initialData,
    select: selectRecommendationChannels,
  });
}
