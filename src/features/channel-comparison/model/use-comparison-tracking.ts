'use client';

import { useEffect, useLayoutEffect } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  currentAttempt,
  failComparisonAttempt,
  recordComparisonFrame,
  recordComparisonRouteEntered,
  type ComparisonFrame,
} from './comparison-attempt';
import type { ChannelComparisonInput } from './channel-comparison-query';

export function useComparisonCancellation(client: QueryClient) {
  useEffect(() => {
    function cancel() {
      const attempt = currentAttempt(client);
      if (attempt) {
        failComparisonAttempt(client, attempt.attemptId, 'cancelled');
      }
    }
    window.addEventListener('pagehide', cancel);
    window.addEventListener('popstate', cancel);
    return () => {
      window.removeEventListener('pagehide', cancel);
      window.removeEventListener('popstate', cancel);
      // 결과 화면으로 이동할 때는 첫 클릭부터 진행 중인 계측을 이어간다.
      if (window.location.pathname !== '/compare/result') {
        cancel();
      }
    };
  }, [client]);
}

export function useComparisonTracking(
  { channelIds, onboardingId }: ChannelComparisonInput,
  frame: ComparisonFrame | null,
) {
  const client = useQueryClient();
  useComparisonCancellation(client);
  useLayoutEffect(() => {
    const id = recordComparisonRouteEntered(client, { channelIds, onboardingId });
    if (!id || !frame) {
      return;
    }
    const handle = requestAnimationFrame(() => recordComparisonFrame(client, id, frame));
    return () => cancelAnimationFrame(handle);
  }, [client, channelIds, onboardingId, frame]);
}
