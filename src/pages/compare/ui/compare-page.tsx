'use client';

import { Suspense, type JSX } from 'react';
import { useComparisonNavigation } from '@/features/channel-comparison';

import { CompareChannelSelection } from './compare-channel-selection';
import { Stack } from '@/shared/ui/layout/stack';

export function ComparePage(): JSX.Element {
  const navigate = useComparisonNavigation('compare');

  return (
    <Stack as="main" className="bg-surface-background-default min-h-0 flex-1 overflow-hidden">
      <Suspense>
        <CompareChannelSelection onComplete={navigate} />
      </Suspense>
    </Stack>
  );
}
