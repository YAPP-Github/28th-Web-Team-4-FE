'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useComparisonCancellation } from './use-comparison-tracking';
import type { ComparisonEntryPoint } from './analytics';
import {
  createChannelComparisonHref,
  isComparisonSelectionComplete,
} from './channel-comparison-query';
import { failComparisonAttempt, startComparisonAttempt } from './comparison-attempt';

export function useComparisonNavigation(entryPoint: ComparisonEntryPoint, onboardingId?: string) {
  const client = useQueryClient();
  useComparisonCancellation(client);
  const router = useRouter();

  return (channelIds: readonly string[]) => {
    const startedAt = performance.now();
    if (!isComparisonSelectionComplete(channelIds)) {
      return;
    }
    const href = createChannelComparisonHref(channelIds, { onboardingId });
    const id = startComparisonAttempt(
      client,
      { channelIds, onboardingId: onboardingId ?? null },
      entryPoint,
      startedAt,
    );
    try {
      // before 단계에서는 연타 시에도 기존 이동 동작을 유지한다.
      router.push(href);
    } catch (error) {
      if (id) {
        failComparisonAttempt(client, id, 'navigation_error');
      }
      throw error;
    }
  };
}
