import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { configureAnalyticsCapture, type AnalyticsCapture } from '@/shared/lib/analytics/capture';
import { RecommendSavedResultPage } from './recommend-saved-result-page';

const { useSavedRecommendationMock } = vi.hoisted(() => ({
  useSavedRecommendationMock:
    vi.fn<() => { data?: { data: unknown[] }; isPending: boolean; isError: boolean }>(),
}));
vi.mock('@/pages/recommend-result/api/use-saved-recommendation', () => ({
  useSavedRecommendation: useSavedRecommendationMock,
}));
vi.mock('@/pages/recommend-result/model/recommended-channels', () => ({
  mapRecommendationItemsToChannels: () => [],
}));
vi.mock('@/features/channel-comparison', () => ({
  useComparisonNavigation: () => () => undefined,
}));
vi.mock('./recommend-result-page', () => ({ RecommendResultPage: () => <div>추천 상세</div> }));

it('저장된 추천은 정상 렌더링 후 일반 추천과 구분해 기록한다', () => {
  const client = new QueryClient();
  const capture = vi.fn<AnalyticsCapture>();
  configureAnalyticsCapture(client, capture);
  useSavedRecommendationMock.mockReturnValue({ isPending: true, isError: false });
  const page = (
    <QueryClientProvider client={client}>
      <RecommendSavedResultPage recommendationId="private-id" />
    </QueryClientProvider>
  );
  const view = render(page);
  expect(capture).not.toHaveBeenCalled();
  useSavedRecommendationMock.mockReturnValue({
    isPending: false,
    isError: false,
    data: { data: [{}, {}] },
  });
  view.rerender(
    <QueryClientProvider client={client}>
      <RecommendSavedResultPage recommendationId="private-id" />
    </QueryClientProvider>,
  );
  expect(capture).toHaveBeenCalledWith({
    name: 'saved_result_view',
    properties: { result_type: 'recommendation', channel_count: 2 },
  });
  expect(capture).toHaveBeenCalledTimes(1);
});
