import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { configureAnalyticsCapture, type AnalyticsCapture } from '@/shared/lib/analytics/capture';
import { SavedResultsCard } from './saved-results-card';

it('탭 전환, 실제 상세 링크, 더보기 클릭만 기록한다', async () => {
  const client = new QueryClient();
  const capture = vi.fn<AnalyticsCapture>();
  configureAnalyticsCapture(client, capture);
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={client}>
      <SavedResultsCard
        isLoggedIn
        recommendations={[
          { id: 'private-id', title: 'private-title', lastRecommendedAt: '', channelNames: [] },
        ]}
        comparisons={[
          { id: 'comparison-id', title: 'private-title', savedAt: '', channelNames: [] },
        ]}
        simulations={[
          { id: 'simulation-id', title: 'private-title', savedAt: '', channelNames: [] },
        ]}
      />
    </QueryClientProvider>,
  );
  expect(capture).not.toHaveBeenCalled();
  await user.click(screen.getByRole('link', { name: /private-title 저장된 추천 결과/ }));
  await user.click(screen.getByRole('tab', { name: '채널 비교' }));
  await user.click(screen.getByRole('link', { name: /private-title 저장된 채널 비교 결과/ }));
  await user.click(screen.getByRole('tab', { name: '예산 시뮬레이션' }));
  await user.click(screen.getByRole('link', { name: /private-title 저장된 시뮬레이션 결과/ }));
  await user.click(screen.getByRole('link', { name: /더보기/ }));
  expect(capture.mock.calls.map(([event]) => event)).toEqual([
    { name: 'saved_result_open', properties: { result_type: 'recommendation' } },
    { name: 'saved_results_tab_view', properties: { result_type: 'comparison' } },
    { name: 'saved_result_open', properties: { result_type: 'comparison' } },
    { name: 'saved_results_tab_view', properties: { result_type: 'simulation' } },
    { name: 'saved_result_open', properties: { result_type: 'simulation' } },
    // 더보기 링크는 현재 어떤 탭이든 추천 결과 목록으로 이동한다.
    { name: 'saved_result_list_expand', properties: { result_type: 'recommendation' } },
  ]);
});
