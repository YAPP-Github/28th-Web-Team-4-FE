'use client';

import { useSuspenseQuery } from '@tanstack/react-query';
import { redirect } from 'next/navigation';

import { getRecommendationsOptions } from '@/shared/api/generated/@tanstack/react-query.gen';

export function RecommendOnboardingProcessingQuery({
  onboardingId,
}: {
  onboardingId: string;
}): never {
  useSuspenseQuery(getRecommendationsOptions({ query: { onboardingId } }));
  return redirect(`/recommend/${onboardingId}`);
}
