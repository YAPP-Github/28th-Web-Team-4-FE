'use client';

import { Suspense, type JSX } from 'react';

import { CompareChannelSelection } from './compare-channel-selection';
import { Stack } from '@/shared/ui/layout/stack';

export function ComparePage(): JSX.Element {
  return (
    <Stack as="main" className="bg-surface-background-default min-h-0 flex-1 overflow-hidden">
      <Suspense>
        <CompareChannelSelection />
      </Suspense>
    </Stack>
  );
}
