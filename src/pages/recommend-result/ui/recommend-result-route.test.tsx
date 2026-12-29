import type { GetRecommendationsResponse } from '@/shared/api/generated';
import { getRecommendationsQueryKey } from '@/shared/api/generated/@tanstack/react-query.gen';
import { hasActiveAuthSession } from '@/shared/lib/auth/session-cookie';

import { RecommendResultWithRecommendations } from './recommend-result-page';
import { RecommendResultRoute } from './recommend-result-route';

const { fetchQueryMock } = vi.hoisted(() => ({
  fetchQueryMock: vi.fn<(options: unknown) => Promise<GetRecommendationsResponse>>(),
}));

const requestHeaders = new Headers();
vi.mock('next/headers', () => ({ headers: () => Promise.resolve(requestHeaders) }));
vi.mock('@/shared/lib/auth/session-cookie', () => ({
  hasActiveAuthSession: vi.fn<() => Promise<boolean>>(),
}));
vi.mock('@/shared/lib/query-client', () => ({
  getQueryClient: () => ({ fetchQuery: fetchQueryMock }),
}));
const hasActiveAuthSessionMock = vi.mocked(hasActiveAuthSession);

const recommendations = { success: true, data: [], code: null, error: null };

describe('RecommendResultRoute', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requestHeaders.set('sec-fetch-dest', 'document');
    fetchQueryMock.mockResolvedValue(recommendations);
  });

  it('passes an authenticated session and the route id to the recommendation result', async () => {
    hasActiveAuthSessionMock.mockResolvedValue(true);

    const resultElement = await RecommendResultRoute({
      params: Promise.resolve({ id: 'onboarding-87' }),
    });

    expect(resultElement.type).toBe(RecommendResultWithRecommendations);
    expect(resultElement.props).toMatchObject({
      isGuest: false,
      onboardingId: 'onboarding-87',
      initialData: recommendations,
    });
    expect(fetchQueryMock).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        queryKey: getRecommendationsQueryKey({ query: { onboardingId: 'onboarding-87' } }),
      }),
    );
  });

  it('첫 조회 후 앱 내 전환에서는 서버가 중복 조회하지 않는다', async () => {
    requestHeaders.set('sec-fetch-dest', 'empty');
    await RecommendResultRoute({ params: Promise.resolve({ id: 'first' }) });
    expect(fetchQueryMock).not.toHaveBeenCalled();
  });

  it('passes a guest session when there is no active auth session', async () => {
    hasActiveAuthSessionMock.mockResolvedValue(false);

    const resultElement = await RecommendResultRoute({
      params: Promise.resolve({ id: 'onboarding-guest' }),
    });

    expect(resultElement.props).toMatchObject({
      isGuest: true,
      onboardingId: 'onboarding-guest',
    });
  });

  it('서버 조회 실패를 결과 데이터로 넘기지 않고 라우트 오류 경계에 전파한다', async () => {
    const error = new Error('recommendations request failed');
    fetchQueryMock.mockRejectedValueOnce(error);

    await expect(RecommendResultRoute({ params: Promise.resolve({ id: 'first' }) })).rejects.toBe(
      error,
    );
    expect(fetchQueryMock).toHaveBeenCalledOnce();
  });
});
