import type { JSX } from 'react';
import { headers } from 'next/headers';

import { getRecommendationsOptions } from '@/shared/api/generated/@tanstack/react-query.gen';
import { hasActiveAuthSession } from '@/shared/lib/auth/session-cookie';
import { getQueryClient } from '@/shared/lib/query-client';

import { RecommendResultWithRecommendations } from './recommend-result-page';

type RecommendResultRouteProps = {
  params: Promise<{
    id: string;
  }>;
};

/** 문서 진입은 서버에서 조회하고 앱 내 전환은 첫 조회가 채운 브라우저 캐시를 우선한다. */
export async function RecommendResultRoute({
  params,
}: RecommendResultRouteProps): Promise<JSX.Element> {
  const [{ id }, isAuthenticated, requestHeaders] = await Promise.all([
    params,
    hasActiveAuthSession(),
    headers(),
  ]);
  const initialData =
    requestHeaders.get('sec-fetch-dest') === 'empty'
      ? undefined
      : await getQueryClient().fetchQuery(
          getRecommendationsOptions({ query: { onboardingId: id } }),
        );

  return (
    <RecommendResultWithRecommendations
      key={id}
      isGuest={!isAuthenticated}
      onboardingId={id}
      initialData={initialData}
    />
  );
}
