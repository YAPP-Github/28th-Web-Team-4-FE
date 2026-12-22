import type { JSX, ReactNode } from 'react';

import { cn } from '@/shared/ui/cn';
import { Grid } from '@/shared/ui/layout/grid';

type CompareResultCardListProps = {
  children: ReactNode;
  readOnly?: boolean;
  'aria-hidden'?: boolean;
};

export function CompareResultCardList({
  children,
  readOnly,
  ...props
}: CompareResultCardListProps): JSX.Element {
  return (
    <Grid
      {...props}
      as="ul"
      className={cn(
        'gap-012 w-full grid-cols-1 lg:grid-cols-3',
        // 적합도가 있는 카드 높이를 확보해 추가 버튼과 로딩 카드가 교체돼도 본문 위치를 유지한다.
        !readOnly && 'auto-rows-[minmax(116px,auto)]',
      )}
    >
      {children}
    </Grid>
  );
}
