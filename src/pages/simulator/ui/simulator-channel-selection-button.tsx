'use client';

import { useState, type JSX } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { SimulationResponse } from '@/shared/api/generated';

import { SimulatorFilterPanel } from '@/features/simulator-filter';
import { Flex } from '@/shared/ui/layout/flex';
import { Analytics } from '@/shared/lib/analytics/analytics';

export function SimulatorChannelSelectionButton({
  selectedChannelIds,
  onSimulationResult,
  onChannelRemove,
  initialFilterOpen = false,
}: {
  selectedChannelIds: readonly string[];
  onSimulationResult: (result: SimulationResponse) => void;
  onChannelRemove?: (channelId: string) => void;
  initialFilterOpen?: boolean;
}): JSX.Element {
  const [isFilterOpen, setIsFilterOpen] = useState(initialFilterOpen);

  return (
    <>
      <Flex className="bottom-040 pointer-events-none fixed inset-x-0 z-20 justify-center">
        <Analytics.Button
          event="simulation_filter_open"
          properties={{}}
          frame="button"
          tone="secondary"
          size="m"
          type="button"
          onClick={() => setIsFilterOpen(true)}
          leftIcon={<SlidersHorizontal aria-hidden className="size-full" strokeWidth={2} />}
          className="bg-surface-highest px-024 shadow-drop-shadow-01 motion-safe:animate-simulator-channel-selection-enter [&>span>span]:gap-010 [&>span>span]:typo-subtitle-xxl pointer-events-auto h-11 rounded-[var(--radius-max)] backdrop-blur-[2px] motion-reduce:animate-none"
        >
          필터 조정하기
        </Analytics.Button>
      </Flex>
      <SimulatorFilterPanel
        key={selectedChannelIds.join(',')}
        open={isFilterOpen}
        onOpenChange={setIsFilterOpen}
        selectedChannelIds={selectedChannelIds}
        onSimulationResult={onSimulationResult}
        onChannelRemove={onChannelRemove}
      />
    </>
  );
}
