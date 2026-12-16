import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, userEvent, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Analytics } from '@/shared/lib/analytics/analytics';
import { configureAnalyticsCapture } from '@/shared/lib/analytics/capture';

function AnalyticsExample() {
  const [events, setEvents] = useState<string[]>([]);
  const [client] = useState(() => {
    const queryClient = new QueryClient();
    configureAnalyticsCapture(queryClient, (event) =>
      setEvents((previous) => [...previous, event.name]),
    );
    return queryClient;
  });
  return (
    <QueryClientProvider client={client}>
      <Analytics.Screen name="saved_results" entryPoint="mypage" isLoggedIn>
        <Analytics.Button
          event="saved_result_open"
          properties={{ result_type: 'comparison' }}
          frame="button"
          tone="stroke"
        >
          결과 열기
        </Analytics.Button>
        <Analytics.Link
          event="saved_result_open"
          properties={{ result_type: 'comparison' }}
          href="/compare"
          onClick={(event) => event.preventDefault()}
        >
          비교로 이동
        </Analytics.Link>
        <Analytics.Button
          event="saved_result_open"
          properties={{ result_type: 'comparison' }}
          frame="button"
          nativeButton={false}
          render={
            <Analytics.Link
              event="saved_result_open"
              properties={{ result_type: 'comparison' }}
              href="/compare"
              onClick={(event) => event.preventDefault()}
            />
          }
        >
          버튼 링크
        </Analytics.Button>
        <p>기록된 클릭 {events.length}개</p>
      </Analytics.Screen>
    </QueryClientProvider>
  );
}
const meta = { title: 'analytics/클릭 계측', component: AnalyticsExample } satisfies Meta<
  typeof AnalyticsExample
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const ButtonAndLink: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: '결과 열기' }));
    await userEvent.click(canvas.getByRole('link', { name: '비교로 이동' }));
    await expect(canvas.getByText('기록된 클릭 2개')).toBeInTheDocument();
    canvas.getByRole('button', { name: '버튼 링크' }).focus();
    await userEvent.keyboard('{Enter}');
    await expect(canvas.getByText('기록된 클릭 3개')).toBeInTheDocument();
  },
};
