import type { JSX } from 'react';

import { Flex } from '@/shared/ui/layout/flex';
import { Grid } from '@/shared/ui/layout/grid';
import { HStack } from '@/shared/ui/layout/h-stack';
import { JustifyBetween } from '@/shared/ui/layout/justify-between';
import { Stack } from '@/shared/ui/layout/stack';
import { VStack } from '@/shared/ui/layout/v-stack';
import { Skeleton } from '@/shared/ui/skeleton';

import { CompareResultCardList } from './compare-result-card-list';
import { CompareResultLayout } from './compare-result-layout';

const slots = ['first', 'second', 'third'] as const;

export function CompareResultChannelCardSkeleton(): JSX.Element {
  return (
    <VStack
      aria-hidden
      data-testid="comparison-card-skeleton"
      className="bg-surface-lowest gap-010 px-016 py-018 w-full rounded-[var(--radius-m)]"
    >
      <Skeleton className="size-024 rounded-[var(--radius-xs)]" />
      <VStack className="gap-008 py-004">
        <Skeleton className="h-014 w-[92px] rounded-[var(--radius-xxs)]" />
        <Skeleton className="h-016 w-[60px] rounded-[var(--radius-xxs)]" />
      </VStack>
    </VStack>
  );
}

function PerformanceSkeleton(): JSX.Element {
  return (
    <Stack
      aria-hidden
      className="bg-surface-lowest gap-024 px-030 pt-024 pb-036 rounded-[var(--radius-l)]"
    >
      <JustifyBetween className="gap-012 items-center">
        <Skeleton className="h-018 w-[174px] rounded-[var(--radius-xxs)]" />
        <Skeleton className="h-036 w-[120px] rounded-[var(--radius-s)]" />
      </JustifyBetween>
      <Stack className="gap-022">
        {slots.map((slot) => (
          <HStack key={slot} className="gap-014">
            <Skeleton className="size-040 rounded-[var(--radius-xs)]" />
            <Stack className="gap-008 flex-1">
              <JustifyBetween className="h-022 items-center">
                <Skeleton className="h-014 w-1/4 rounded-[var(--radius-xxs)]" />
                <Skeleton className="h-012 w-1/3 rounded-[var(--radius-xxs)]" />
              </JustifyBetween>
              <Skeleton className="h-012 rounded-[var(--radius-xxs)]" />
            </Stack>
          </HStack>
        ))}
      </Stack>
    </Stack>
  );
}

function DetailsSkeleton(): JSX.Element {
  return (
    <Stack
      aria-hidden
      className="bg-surface-lowest gap-024 px-030 py-024 rounded-[var(--radius-l)]"
    >
      <Skeleton className="my-004 h-018 w-[128px] rounded-[var(--radius-xxs)]" />
      <Stack className="divide-outline-low divide-y">
        <Skeleton className="h-032" />
        {['budget', 'audience', 'formats', 'targeting'].map((row) => (
          <Grid key={row} className="gap-016 h-[70px] grid-cols-4 items-center">
            <Skeleton className="h-014 w-3/4 rounded-[var(--radius-xxs)]" />
            {slots.map((slot) => (
              <Skeleton key={slot} className="h-012 rounded-[var(--radius-xxs)]" />
            ))}
          </Grid>
        ))}
      </Stack>
    </Stack>
  );
}

export function CompareResultSkeleton(): JSX.Element {
  return (
    <CompareResultLayout
      loading="initial"
      info={<Skeleton className="size-018 shrink-0 rounded-full" />}
      action={<Skeleton className="h-[46px] w-full rounded-[var(--radius-s)] lg:w-[161px]" />}
    >
      <CompareResultCardList aria-hidden>
        {slots.map((slot) => (
          <Flex as="li" key={slot} aria-hidden>
            <CompareResultChannelCardSkeleton />
          </Flex>
        ))}
      </CompareResultCardList>
      <PerformanceSkeleton />
      <DetailsSkeleton />
      <Flex aria-hidden className="gap-020 flex-col lg:flex-row">
        {['cpc', 'cpm'].map((metric) => (
          <Stack
            key={metric}
            className="bg-surface-lowest gap-024 px-030 py-024 h-[244px] w-full rounded-[var(--radius-l)]"
          >
            <Skeleton className="h-018 w-1/3 rounded-[var(--radius-xxs)]" />
            <Skeleton className="flex-1 rounded-[var(--radius-xs)]" />
          </Stack>
        ))}
      </Flex>
      <Stack
        aria-hidden
        className="bg-surface-lowest gap-024 px-030 py-024 rounded-[var(--radius-l)]"
      >
        <Skeleton className="h-018 w-[116px] rounded-[var(--radius-xxs)]" />
        {slots.map((slot) => (
          <Skeleton key={slot} className="h-[104px] rounded-[var(--radius-m)]" />
        ))}
      </Stack>
    </CompareResultLayout>
  );
}
