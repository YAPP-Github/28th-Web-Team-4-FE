import type { JSX } from 'react';

import { Button } from '@/shared/ui/button';
import { Center } from '@/shared/ui/layout/center';
import { Stack } from '@/shared/ui/layout/stack';
import { Placeholder } from '@/shared/ui/placeholder';

type CompareResultErrorStateProps = {
  onRetry: () => void;
  onReselectChannels: () => void;
};

export function CompareResultErrorState({
  onRetry,
  onReselectChannels,
}: CompareResultErrorStateProps): JSX.Element {
  return (
    <Center as="main" className="bg-surface-background-default px-016 py-040 min-h-0 flex-1">
      <Stack role="alert" className="gap-024 w-full max-w-[320px] items-center">
        <Placeholder title="비교 결과를 불러오지 못했어요" subtitle="잠시 후 다시 시도해 주세요" />
        <Stack className="gap-012 w-full">
          <Button frame="button" tone="primary" size="m" className="w-full" onClick={onRetry}>
            다시 시도
          </Button>
          <Button frame="button" tone="stroke" className="w-full" onClick={onReselectChannels}>
            채널 다시 선택
          </Button>
        </Stack>
      </Stack>
    </Center>
  );
}
