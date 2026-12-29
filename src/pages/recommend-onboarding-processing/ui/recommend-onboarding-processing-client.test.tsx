/** 온보딩 직후의 첫 추천 조회는 결과 페이지 재조회와 복구 동작이 다르다. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { ErrorBoundary } from 'react-error-boundary';

import { getRecommendationsQueryKey } from '@/shared/api/generated/@tanstack/react-query.gen';
import { server } from '@/shared/api/mocks/server';
import { getQueryClient } from '@/shared/lib/query-client';

import {
  RecommendOnboardingProcessingClient,
  RecommendOnboardingProcessingError,
} from './recommend-onboarding-processing-client';

const replace = vi.fn<(href: string) => void>();
const redirect = vi.fn<(href: string) => void>();
vi.mock('next/navigation', () => ({
  redirect: (href: string) => redirect(href),
  useRouter: () => ({ replace }),
}));
vi.mock('@/shared/api/hey-api', () => ({
  createClientConfig: () => ({ baseUrl: 'http://localhost' }),
}));

function renderProcessing() {
  const client = new QueryClient({ defaultOptions: getQueryClient().getDefaultOptions() });
  render(
    <QueryClientProvider client={client}>
      <ErrorBoundary fallback={<RecommendOnboardingProcessingError />}>
        <RecommendOnboardingProcessingClient onboardingId="first" />
      </ErrorBoundary>
    </QueryClientProvider>,
  );
  return client;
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

it.each([
  ['다시 추천받기', '/recommend'],
  ['홈 화면으로', '/'],
])('첫 조회 실패 후 %s 선택 시 재요청 없이 이동한다', async (label, path) => {
  const user = userEvent.setup();
  const count = vi.fn<() => void>();
  server.use(
    http.get('http://localhost/api/v1/recommendations', () => {
      count();
      return HttpResponse.json(
        { success: false, error: { message: '비공개 오류' } },
        { status: 500 },
      );
    }),
  );
  renderProcessing();
  const dialog = await screen.findByRole('dialog', { name: '일시적인 오류가 발생했어요' });
  expect(dialog).toHaveTextContent('요청하신 페이지를 찾을 수 없어요.');
  expect(dialog).toHaveTextContent('다시 시도해 주세요.');
  expect(screen.queryByText('비공개 오류')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: label }));
  expect(replace).toHaveBeenCalledExactlyOnceWith(path);
  expect(count).toHaveBeenCalledOnce();
});

it('온보딩을 찾을 수 없으면 오류를 기록하고 탭 복귀와 재연결 시 팝업을 유지한다', async () => {
  server.use(
    http.get('http://localhost/api/v1/recommendations', () =>
      HttpResponse.json(
        {
          success: false,
          data: null,
          error: { code: 'ONB-007', message: '온보딩 정보가 없습니다.' },
        },
        { status: 404 },
      ),
    ),
  );
  const client = renderProcessing();
  expect(await screen.findByRole('dialog', { name: '일시적인 오류가 발생했어요' })).toBeVisible();
  const queryKey = getRecommendationsQueryKey({ query: { onboardingId: 'first' } });
  expect(client.getQueryState(queryKey)?.error).toMatchObject({
    name: 'ApiError',
    status: 404,
  });
  act(() => {
    client.getQueryCache().onFocus();
    client.getQueryCache().onOnline();
  });
  expect(client.isFetching({ queryKey })).toBe(0);
  expect(redirect).not.toHaveBeenCalled();
});
