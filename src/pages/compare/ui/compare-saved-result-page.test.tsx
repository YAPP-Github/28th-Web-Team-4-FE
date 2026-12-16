import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { configureAnalyticsCapture, type AnalyticsCapture } from '@/shared/lib/analytics/capture';
import { CompareSavedResultPage } from './compare-saved-result-page';

const { useSavedComparisonMock } = vi.hoisted(() => ({
  useSavedComparisonMock:
    vi.fn<() => { data?: { data: { items: unknown[] } }; isPending: boolean; isError: boolean }>(),
}));
vi.mock('@/pages/compare/api/use-saved-channel-comparison', () => ({
  useSavedChannelComparison: useSavedComparisonMock,
}));
vi.mock('@/pages/compare/model/channel-comparison-adapter', () => ({
  mapChannelComparisonItemsToChannels: (items: unknown[]) => items,
}));
vi.mock('./compare-result-channel-cards', () => ({ CompareResultChannelCards: () => null }));
vi.mock('./compare-result-channel-cost', () => ({ CompareResultChannelCost: () => null }));
vi.mock('./compare-result-channel-details', () => ({
  CompareResultChannelDetailsTable: () => null,
}));
vi.mock('./compare-result-channel-insights-dqa', () => ({
  CompareResultChannelInsightsDqa: () => null,
}));
vi.mock('./compare-result-channel-performance', () => ({
  CompareResultChannelPerformance: () => null,
}));
vi.mock('./compare-result-sub-header', () => ({ CompareResultSubHeader: () => null }));

it('저장된 비교는 오류와 로딩을 제외하고 정상 결과만 기록한다', () => {
  const client = new QueryClient();
  const capture = vi.fn<AnalyticsCapture>();
  configureAnalyticsCapture(client, capture);
  const page = () => (
    <QueryClientProvider client={client}>
      <CompareSavedResultPage comparisonId="private-id" />
    </QueryClientProvider>
  );
  useSavedComparisonMock.mockReturnValue({ isPending: false, isError: true });
  const view = render(page());
  expect(capture).not.toHaveBeenCalled();
  useSavedComparisonMock.mockReturnValue({
    isPending: false,
    isError: false,
    data: { data: { items: [{}, {}, {}] } },
  });
  view.rerender(page());
  expect(capture).toHaveBeenCalledWith({
    name: 'saved_result_view',
    properties: { result_type: 'comparison', channel_count: 3 },
  });
  expect(capture).toHaveBeenCalledTimes(1);
});
