'use client';

import type { JSX } from 'react';

import { useSavedSimulation } from '@/pages/simulator/api/use-saved-simulation';
import { useSavedResultView } from '@/shared/lib/analytics/saved-result-view';
import { Center } from '@/shared/ui/layout/center';
import { Stack } from '@/shared/ui/layout/stack';
import { Placeholder } from '@/shared/ui/placeholder';

import { SimulatorPage } from './simulator-page';
import { SimulatorSubHeader } from './simulator-sub-header';

function SavedSimulationState({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}): JSX.Element {
  return (
    <Stack as="main" className="bg-surface-background-default min-h-0 flex-1 overflow-hidden">
      <SimulatorSubHeader title="저장된 시뮬레이션 결과" showSaveAction={false} />
      <Center className="bg-surface-background-default px-016 py-040 min-h-0 flex-1">
        <Placeholder title={title} subtitle={subtitle} />
      </Center>
    </Stack>
  );
}

export function SimulatorSavedResultPage({ simulationId }: { simulationId: string }): JSX.Element {
  const simulationQuery = useSavedSimulation(simulationId);
  useSavedResultView(
    simulationId,
    'simulation',
    simulationQuery.data?.data.items.length,
    !simulationQuery.isPending && !simulationQuery.isError,
  );

  if (simulationQuery.isPending) {
    return (
      <SavedSimulationState
        title="시뮬레이션 결과를 불러오고 있어요"
        subtitle="저장된 결과를 준비하고 있습니다"
      />
    );
  }

  if (simulationQuery.isError) {
    return (
      <SavedSimulationState
        title="시뮬레이션 결과를 불러오지 못했어요"
        subtitle="잠시 후 다시 시도해 주세요"
      />
    );
  }

  const simulationResult = simulationQuery.data.data;
  const selectedChannelIds = simulationResult.items.map((item) => item.channelId);

  return (
    <SimulatorPage
      isLogin
      isChannelSelectionComplete={selectedChannelIds.length > 0}
      selectedChannelIds={selectedChannelIds}
      initialSimulationResult={simulationResult}
      isSavedResult
    />
  );
}
