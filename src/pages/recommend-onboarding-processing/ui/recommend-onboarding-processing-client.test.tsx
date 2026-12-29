/** 온보딩 직후의 첫 추천 조회는 결과 페이지 재조회와 복구 동작이 다르다. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import { server } from '@/shared/api/mocks/server';
import { getQueryClient } from '@/shared/lib/query-client';

import { RecommendOnboardingProcessingClient } from './recommend-onboarding-processing-client';

const redirect = vi.fn<(href: string) => void>();
vi.mock('next/navigation', () => ({
  redirect: (href: string) => redirect(href),
}));
vi.mock('@/shared/api/hey-api', () => ({
  createClientConfig: () => ({ baseUrl: 'http://localhost' }),
}));

function renderProcessing() {
  const client = new QueryClient({ defaultOptions: getQueryClient().getDefaultOptions() });
  render(
    <QueryClientProvider client={client}>
      <RecommendOnboardingProcessingClient onboardingId="first" />
    </QueryClientProvider>,
  );
}

it('조회 중 100% 완료 화면을 유지하고 빈 배열도 결과로 이동한다', async () => {
  const pending = Promise.withResolvers<void>();
  server.use(
    http.get('http://localhost/api/v1/recommendations', async () => {
      await pending.promise;
      return HttpResponse.json({ success: true, data: [] });
    }),
  );
  renderProcessing();
  expect(screen.getByText('입력 완료!')).toBeVisible();
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '100%');
  expect(screen.getByText('나에게 딱 맞는 채널을 찾는 중...')).toBeVisible();
  expect(screen.getByText('잠시만 기다려 주세요')).toBeVisible();
  expect(redirect).not.toHaveBeenCalled();
  pending.resolve();
  await waitFor(() => expect(redirect).toHaveBeenCalledExactlyOnceWith('/recommend/first'));
});
