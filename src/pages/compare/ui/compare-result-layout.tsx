import type { JSX, ReactNode } from 'react';

import { Flex } from '@/shared/ui/layout/flex';
import { Stack } from '@/shared/ui/layout/stack';

import { CompareResultSubHeader } from './compare-result-sub-header';

type CompareResultLayoutProps = {
  action: ReactNode;
  info?: ReactNode;
  loading?: 'initial' | 'changing';
  children: ReactNode;
};

export function CompareResultLayout({
  action,
  info,
  loading,
  children,
}: CompareResultLayoutProps): JSX.Element {
  return (
    <>
      {loading ? (
        <span role="status" className="sr-only">
          {loading === 'initial'
            ? '비교 결과를 불러오고 있어요'
            : '변경된 채널의 비교 결과를 불러오는 중이에요'}
        </span>
      ) : null}
      <Stack
        as="main"
        aria-busy={!!loading}
        data-comparison-skeleton={loading === 'initial' || undefined}
        className="bg-surface-low min-h-0 flex-1 overflow-hidden"
      >
        <CompareResultSubHeader info={info} action={action} />
        <Flex className="px-016 sm:px-032 min-h-0 w-full flex-1 justify-center overflow-y-auto overscroll-y-contain lg:px-120">
          <Stack className="gap-020 pt-040 pb-072 w-full max-w-[792px] self-start">
            {children}
          </Stack>
        </Flex>
      </Stack>
    </>
  );
}
