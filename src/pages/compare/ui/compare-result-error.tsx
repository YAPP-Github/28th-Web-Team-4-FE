'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { currentAttempt, failComparisonAttempt } from '@/features/channel-comparison';
import { captureBoundaryError } from '@/shared/lib/sentry/error-reporting';
import { CompareResultErrorState } from './compare-result-query-states';

export function CompareResultError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const client = useQueryClient();
  const router = useRouter();
  useEffect(() => {
    const attempt = currentAttempt(client);
    if (attempt) {
      failComparisonAttempt(client, attempt.attemptId, 'navigation_error');
    }
    captureBoundaryError(error, {
      boundary: 'next-route',
      feature: 'compare-result',
      operation: 'render',
    });
  }, [client, error]);

  return (
    <CompareResultErrorState onRetry={retry} onReselectChannels={() => router.push('/compare')} />
  );
}
