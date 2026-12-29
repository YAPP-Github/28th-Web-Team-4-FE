/** 온보딩 처리 경로에서 첫 추천을 조회할 ID를 전달한다. */
import type { JSX } from 'react';

import { RecommendOnboardingProcessingClient } from './recommend-onboarding-processing-client';

type RecommendOnboardingProcessingPageProps = {
  params: Promise<{
    onboardingId: string;
  }>;
};

export async function RecommendOnboardingProcessingPage({
  params,
}: RecommendOnboardingProcessingPageProps): Promise<JSX.Element> {
  const { onboardingId } = await params;
  return <RecommendOnboardingProcessingClient onboardingId={onboardingId} />;
}
