'use client';

import { useEffect, type JSX } from 'react';

import { captureBoundaryError } from '@/shared/lib/sentry/error-reporting';
import { Button } from '@/shared/ui/button';
import { Stack } from '@/shared/ui/layout/stack';
import { Center } from '@/shared/ui/layout/center';
import { Placeholder } from '@/shared/ui/placeholder';

type RecommendResultErrorProps = {
  error: Error & { digest?: string };
  retry: () => void;
};

export function RecommendResultError({ error, retry }: RecommendResultErrorProps): JSX.Element {
  useEffect(() => {
    // Server Component 오류는 instrumentation의 onRequestError가 기록한다.
    if (error.digest) {
      return;
    }

    captureBoundaryError(error, {
      boundary: 'next-route',
      feature: 'recommend-result',
      operation: 'render',
    });
  }, [error]);

  return <RecommendResultFailure onRetry={retry} />;
}

/** 라우트 재시도와 추천 쿼리 재시도에 동일한 복구 화면을 사용한다. */
export function RecommendResultFailure({ onRetry }: { onRetry: () => void }): JSX.Element {
  return (
    <Center as="main" className="bg-surface-background-default px-016 py-032 min-h-0 flex-1">
      <Stack className="gap-024 w-full max-w-[320px] items-center">
        <Placeholder title="추천 결과를 불러오지 못했어요" subtitle="잠시 후 다시 시도해 주세요" />
        <Button frame="button" tone="primary" size="m" className="w-full" onClick={onRetry}>
          다시 시도
        </Button>
      </Stack>
    </Center>
  );
}
