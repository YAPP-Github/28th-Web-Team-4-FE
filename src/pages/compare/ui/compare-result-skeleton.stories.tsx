import type { Meta, StoryObj } from '@storybook/nextjs-vite';

import { MOCK_COMPARE_RESULT_CHANNELS } from '@/pages/compare/model/compare-result-channel';
import { ResultSaveButton } from '@/features/result-save-action';
import { Stack } from '@/shared/ui/layout/stack';

import { CompareResultChannelCards } from './compare-result-channel-cards';
import { CompareResultChannelPerformance } from './compare-result-channel-performance';
import { CompareResultLayout } from './compare-result-layout';
import { CompareResultChannelCardSkeleton, CompareResultSkeleton } from './compare-result-skeleton';

const meta = {
  title: 'pages/compare/ResultSkeleton',
  component: CompareResultSkeleton,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <Stack className="h-dvh">
        <Story />
      </Stack>
    ),
  ],
} satisfies Meta<typeof CompareResultSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Initial: Story = {};

const remaining = MOCK_COMPARE_RESULT_CHANNELS.slice(0, 2);

export const Changing: Story = {
  render: () => (
    <CompareResultLayout
      loading="changing"
      action={<ResultSaveButton status="idle" disabled className="w-full lg:w-auto" />}
    >
      <CompareResultChannelCards
        channels={remaining}
        removeDisabled
        onRemoveChannel={() => undefined}
        addChannelSlot={<CompareResultChannelCardSkeleton />}
      />
      <CompareResultChannelPerformance channels={remaining} />
    </CompareResultLayout>
  ),
};
