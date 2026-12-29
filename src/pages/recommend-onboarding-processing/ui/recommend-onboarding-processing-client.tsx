'use client';

import type { JSX } from 'react';
import dynamic from 'next/dynamic';

import { RecommendOnboardingCompletion } from '@/features/ad-onboarding/ui/recommend-onboarding-completion';

/** 첫 조회부터 브라우저 캐시를 사용해 결과 페이지에서 같은 응답을 읽는다. */
export const RecommendOnboardingProcessingClient = dynamic(
  () =>
    import('./recommend-onboarding-processing-query').then(
      (module) => module.RecommendOnboardingProcessingQuery,
    ),
  {
    ssr: false,
    loading: () => <RecommendOnboardingCompletion status="loading" />,
  },
);

export function RecommendOnboardingProcessingError(): JSX.Element {
  return <RecommendOnboardingCompletion status="error" />;
}
