'use client';

import type { JSX } from 'react';
import { Popover } from '@base-ui/react/popover';
import { useQuery } from '@tanstack/react-query';
import { Info } from 'lucide-react';

import { getChannelOptions } from '@/shared/api/generated/@tanstack/react-query.gen';
import { getRecommendationCategoryLabel } from '@/shared/lib/recommendation-labels';

type ComparisonBasis = {
  channelId: string;
  onboardingId: string;
};

const GENERAL_DESCRIPTION = '실제 성과는 소재 · 예산에 따라 달라질 수 있어요.';

function IndustryDescription({ channelId, onboardingId }: ComparisonBasis): JSX.Element {
  const { data: category } = useQuery({
    ...getChannelOptions({ path: { id: channelId }, query: { onboardingId } }),
    select: (response) => response.data.recommendationBasis?.category,
    meta: { sessionScoped: true },
    retry: false,
  });

  return (
    <>
      {category
        ? `수치는 업종(${getRecommendationCategoryLabel(category)}) 평균 기준이에요. `
        : null}
      {GENERAL_DESCRIPTION}
    </>
  );
}

export function CompareResultSubHeaderInfoPopover({
  basis,
}: {
  basis?: ComparisonBasis;
}): JSX.Element {
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label="비교 수치 기준 안내"
        openOnHover
        delay={150}
        closeDelay={100}
        className="text-icon-low hover:text-icon-high focus-visible:outline-sys-primary-default size-018 relative inline-flex shrink-0 touch-manipulation items-center justify-center rounded-full before:absolute before:-inset-[13px] before:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <Info aria-hidden="true" className="size-018" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          side="bottom"
          align="start"
          sideOffset={8}
          collisionPadding={8}
          positionMethod="fixed"
          className="z-30"
        >
          <Popover.Popup
            aria-label="비교 수치 기준 안내"
            initialFocus={false}
            className="bg-surface-lowest p-016 shadow-drop-shadow-02 w-[294px] max-w-[calc(100vw-32px)] rounded-tr-[var(--radius-m)] rounded-br-[var(--radius-m)] rounded-bl-[var(--radius-m)]"
          >
            <Popover.Description className="typo-body-xs text-text-medium m-0 w-full text-pretty">
              {basis ? <IndustryDescription {...basis} /> : GENERAL_DESCRIPTION}
            </Popover.Description>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
