'use client';

import type { DetailAnalytics } from '@/features/channel-detail/model/detail-analytics';
import { Suspense, type JSX, type ReactNode } from 'react';
import { QueryErrorResetBoundary } from '@tanstack/react-query';
import { ErrorBoundary } from 'react-error-boundary';

import { captureBoundaryError } from '@/shared/lib/sentry/error-reporting';
import { ChannelDetailError } from '@/features/channel-detail/ui/channel-detail-error';
import { ChannelDetailQuery } from '@/features/channel-detail/ui/channel-detail-query';

export type ChannelDetailQueryBoundaryProps = {
  channelId: string;
  onboardingId?: string;
  fallback: ReactNode;
  analytics?: DetailAnalytics;
};

function captureChannelDetailError(error: unknown): void {
  captureBoundaryError(error, {
    boundary: 'react-error-boundary',
    feature: 'channel-detail',
    operation: 'query-render',
  });
}

/**
 * 채널 상세 쿼리의 에러/서스펜스 경계를 캡슐화한다.
 * QueryErrorResetBoundary의 reset을 ErrorBoundary에 주입하는 배선만 담당하고,
 * 진입점(openChannelDetailModal)은 채널 식별자와 로딩·에러 UI를 넘긴다.
 */
export function ChannelDetailQueryBoundary({
  channelId,
  onboardingId,
  fallback,
  analytics,
}: ChannelDetailQueryBoundaryProps): JSX.Element {
  return (
    <QueryErrorResetBoundary>
      {({ reset }) => (
        <ErrorBoundary
          onError={captureChannelDetailError}
          onReset={reset}
          fallbackRender={({ resetErrorBoundary }) => (
            <ChannelDetailError onRetry={resetErrorBoundary} />
          )}
        >
          <Suspense fallback={fallback}>
            <ChannelDetailQuery
              channelId={channelId}
              onboardingId={onboardingId}
              analytics={analytics}
            />
          </Suspense>
        </ErrorBoundary>
      )}
    </QueryErrorResetBoundary>
  );
}
