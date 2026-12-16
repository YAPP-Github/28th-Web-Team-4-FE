import { StrictMode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { configureAnalyticsCapture, type AnalyticsCapture } from './capture';
import { useSavedResultView } from './saved-result-view';

function TestView({ count, enabled }: { count: number; enabled: boolean }) {
  useSavedResultView('private-id', 'simulation', count, enabled);
  return null;
}

it('정상 결과를 종류와 채널 개수만으로 기록하고 재조회에서는 중복하지 않는다', () => {
  const client = new QueryClient();
  const capture = vi.fn<AnalyticsCapture>();
  configureAnalyticsCapture(client, capture);
  const tree = (count: number, enabled = true) => (
    <StrictMode>
      <QueryClientProvider client={client}>
        <TestView count={count} enabled={enabled} />
      </QueryClientProvider>
    </StrictMode>
  );
  const view = render(tree(2));
  view.rerender(tree(3, false));
  view.rerender(tree(3));
  expect(capture).toHaveBeenCalledTimes(1);
  expect(capture).toHaveBeenCalledWith({
    name: 'saved_result_view',
    properties: { result_type: 'simulation', channel_count: 2 },
  });
});
