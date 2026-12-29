import { Suspense, type ComponentProps, type ReactNode } from 'react';
import { OverlayProvider } from 'overlay-kit';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type * as MotionReact from 'motion/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import {
  useRecommendOnboardingStore,
  type RecommendOnboardingAnswer,
} from '@/features/ad-onboarding';
import type { ChannelDetailResponse, RecommendationItemResponse } from '@/shared/api/generated';
import { getRecommendationsOptions } from '@/shared/api/generated/@tanstack/react-query.gen';
import { configureAnalyticsCapture, type AnalyticsCapture } from '@/shared/lib/analytics/capture';
import { server } from '@/shared/api/mocks/server';
import type { RecommendedChannel } from '@/pages/recommend-result/model/recommended-channels';

import { RecommendResultPage, RecommendResultWithRecommendations } from './recommend-result-page';
import { RecommendSavedResultPage } from './recommend-saved-result-page';

const { pushMock, showWarningToastMock, trackMock } = vi.hoisted(() => ({
  trackMock: vi.fn<(event: string, properties: Record<string, unknown>) => void>(),
  pushMock: vi.fn<(href: string) => void>(),
  showWarningToastMock: vi.fn<(description: string, options?: { id?: string }) => void>(),
}));

vi.mock('@/shared/lib/analytics/track-client', () => ({ trackClientEvent: trackMock }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
  usePathname: () => '/recommend/onboarding-87',
}));

vi.mock('@/shared/api/hey-api', () => ({
  createClientConfig: (config?: Record<string, unknown>) => ({
    ...config,
    baseUrl: 'http://localhost',
  }),
}));

vi.mock('@number-flow/react', () => ({
  default: ({ value }: { value: number }) => <span>{value}</span>,
}));

vi.mock('@/shared/ui/toast', () => ({
  showWarningToast: showWarningToastMock,
}));

vi.mock('./recommend-result-tutorial-gate', () => ({
  RecommendResultTutorialGate: () => <div data-testid="recommend-result-tutorial-gate" />,
}));

vi.mock('motion/react', async (importOriginal) => {
  const original = await importOriginal<typeof MotionReact>();

  return {
    ...original,
    AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</>,
    motion: {
      create: original.motion.create,
      div: ({
        animate: _animate,
        children,
        custom: _custom,
        exit: _exit,
        initial: _initial,
        transition: _transition,
        variants: _variants,
        ...props
      }: ComponentProps<'div'> & {
        animate?: unknown;
        custom?: unknown;
        exit?: unknown;
        initial?: unknown;
        transition?: unknown;
        variants?: unknown;
      }) => <div {...props}>{children}</div>,
      li: ({
        animate: _animate,
        children,
        custom: _custom,
        initial: _initial,
        variants: _variants,
        ...props
      }: ComponentProps<'li'> & {
        animate?: unknown;
        custom?: unknown;
        initial?: unknown;
        variants?: unknown;
      }) => <li {...props}>{children}</li>,
      span: ({
        animate: _animate,
        children,
        exit: _exit,
        initial: _initial,
        transition: _transition,
        ...props
      }: ComponentProps<'span'> & {
        animate?: unknown;
        exit?: unknown;
        initial?: unknown;
        transition?: unknown;
      }) => <span {...props}>{children}</span>,
      ul: ({
        animate: _animate,
        children,
        custom: _custom,
        initial: _initial,
        variants: _variants,
        ...props
      }: ComponentProps<'ul'> & {
        animate?: unknown;
        custom?: unknown;
        initial?: unknown;
        variants?: unknown;
      }) => <ul {...props}>{children}</ul>,
    },
    useReducedMotion: () => false,
  };
});

const capture = vi.fn<AnalyticsCapture>();
const onboardingAnswer = {
  serviceName: '채소집',
  category: 'SHOPPING_COMMERCE',
  serviceType: 'APP_AND_WEB',
  ageRangeList: ['TWENTIES'],
  adGoal: 'PURCHASE_CONVERSION',
  budget: { minAmount: 500000, maxAmount: 5000000 },
  campaignPeriod: 'ONE_MONTH',
  adExperience: { type: 'FIRST_TIME' },
} as const satisfies RecommendOnboardingAnswer;
const initialStore = useRecommendOnboardingStore.getState();
const RECOMMENDATION_ONBOARDING_ID = 'onboarding-87';
const apiRecommendation = {
  channelId: 'channel-naver',
  channelName: '네이버 검색 광고',
  wordmarkUrl: null,
  matchRate: 88,
  recommendationReason: '설정한 목적과 예산에서 유저에게 도달 효율이 가장 높아요',
  primaryTarget: '20~40대',
  cpcWon: 320,
  pricingModel: 'CPC',
  minBudgetWon: 300000,
  estImpressions: { min: 12000, max: 15000 },
  estClicks: { min: 300, max: 450 },
  isExecutable: true,
  shortfallWon: null,
} as const satisfies RecommendationItemResponse;

const recommendationChannel = {
  id: apiRecommendation.channelId,
  name: apiRecommendation.channelName,
  description: apiRecommendation.recommendationReason,
  cpcPrice: '클릭 1회당 320원~',
  isLowestCpc: false,
  matchRate: apiRecommendation.matchRate,
  thumbnailSrc: '/recommend-assets/naver-search-ad.png',
  metrics: [
    { label: '예상 노출', value: '12,000~15,000회' },
    { label: '예상 클릭', value: '300~450회' },
    { label: '최소 예산', value: '30만' },
    { label: '주요 타깃', value: apiRecommendation.primaryTarget },
    { label: '과금 방식', value: '클릭당(CPC)' },
  ],
} as const satisfies RecommendedChannel;

const apiRecommendations = [
  apiRecommendation,
  {
    ...apiRecommendation,
    channelId: 'channel-youtube',
    channelName: '유튜브 검색 광고',
    matchRate: 84,
  },
  {
    ...apiRecommendation,
    channelId: 'channel-kakao',
    channelName: '카카오 검색 광고',
    matchRate: 81,
  },
] satisfies RecommendationItemResponse[];

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });

  return { promise, resolve };
}

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

function renderWithProviders(children: ReactNode, queryClient = createQueryClient()) {
  configureAnalyticsCapture(queryClient, capture);

  return render(
    <QueryClientProvider client={queryClient}>
      <OverlayProvider>{children}</OverlayProvider>
    </QueryClientProvider>,
  );
}

function renderRecommendResultPage(props?: { isGuest?: boolean }) {
  return renderWithProviders(<RecommendResultPage headerAction={null} {...props} />);
}

function getSelectionCheckbox(name: string) {
  return screen.getByRole('checkbox', { name: `${name} 비교 목록 선택` });
}

function mockRecommendations(
  recommendations: readonly RecommendationItemResponse[] = [apiRecommendation],
) {
  server.use(
    http.get(/\/api\/v1\/recommendations$/, () => {
      return HttpResponse.json({
        success: true,
        data: recommendations,
      });
    }),
  );
}

function createChannelDetailResponse(
  overrides: Partial<NonNullable<ChannelDetailResponse>> = {},
): NonNullable<ChannelDetailResponse> {
  return {
    id: 'channel-naver',
    name: '네이버 검색 광고',
    tagline: '검색 의도가 높은 고객에게 도달하기 좋아요',
    iconUrl: null,
    previewImageUrls: [],
    description: '검색 광고로 구매 의도가 높은 고객을 만날 수 있어요',
    primaryCategory: 'SHOPPING_COMMERCE',
    mediaType: 'SEARCH',
    suitableCategories: ['SHOPPING_COMMERCE'],
    ageBandCodes: ['AGE_20S'],
    primaryAgeBand: '20대',
    primaryGender: 'ALL',
    audienceSummary: null,
    audienceTraits: null,
    advantages: [],
    minBudgetWon: null,
    maxBudgetWon: null,
    executionType: 'SELF',
    adFormats: [],
    targetingMethods: [],
    products: [],
    audienceMetrics: [],
    references: [],
    recommendationBasis: null,
    tags: [],
    ...overrides,
  };
}

function mockChannelDetail(onRequest?: (url: URL) => void) {
  server.use(
    http.get(/\/api\/v1\/channels\/[^/]+$/, ({ request }) => {
      onRequest?.(new URL(request.url));

      return HttpResponse.json({
        success: true,
        data: createChannelDetailResponse(),
      });
    }),
  );
}

function renderRecommendResultWithRecommendations(
  recommendations?: readonly RecommendationItemResponse[],
  { isGuest = false }: { isGuest?: boolean } = {},
) {
  mockRecommendations(recommendations);

  return renderWithProviders(
    <Suspense fallback={<div>loading</div>}>
      <RecommendResultWithRecommendations
        isGuest={isGuest}
        onboardingId={RECOMMENDATION_ONBOARDING_ID}
      />
    </Suspense>,
  );
}

describe('RecommendResultPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pushMock.mockReset();
    useRecommendOnboardingStore.setState(initialStore, true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('선택 추가·제거·초과를 실제 결과대로 기록한다', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <RecommendResultPage headerAction={null} analyticsSource="recommendation" />,
    );
    const boxes = screen.getAllByRole('checkbox', { name: /비교 목록 선택/ });
    await user.click(boxes[0]);
    await user.click(boxes[1]);
    await user.click(boxes[2]);
    await user.click(boxes[3]);
    await user.click(boxes[0]);
    expect(capture.mock.calls.map(([event]) => event.name)).toEqual([
      'recommendation_compare_add',
      'recommendation_compare_add',
      'recommendation_compare_add',
      'recommendation_compare_limit_reach',
      'recommendation_compare_remove',
    ]);
    expect(capture).toHaveBeenNthCalledWith(1, {
      name: 'recommendation_compare_add',
      properties: {
        channel_id: 'naver-search-ad',
        rank: 1,
        selected_count: 1,
        entry_point: 'recommendation',
        is_logged_in: true,
      },
    });
    expect(capture).toHaveBeenNthCalledWith(4, {
      name: 'recommendation_compare_limit_reach',
      properties: {
        channel_id: 'meta-ad',
        rank: 4,
        selected_count: 3,
        entry_point: 'recommendation',
        is_logged_in: true,
      },
    });
    expect(capture).toHaveBeenNthCalledWith(5, {
      name: 'recommendation_compare_remove',
      properties: {
        channel_id: 'naver-search-ad',
        rank: 1,
        selected_count: 2,
        entry_point: 'recommendation',
        is_logged_in: true,
      },
    });
    expect(pushMock).not.toHaveBeenCalled();
  });

  it.each([true, false])('빈 배열이면 다시 입력하기만 제공한다 (게스트 %s)', async (isGuest) => {
    renderRecommendResultWithRecommendations([], { isGuest });
    expect(await screen.findByText('조건에 맞는 채널이 없어요')).toBeVisible();
    expect(screen.getByText('서비스 정보를 다시 입력해 주세요.')).toBeVisible();
    expect(screen.getByRole('button', { name: '다시 입력하기' })).toHaveAttribute(
      'href',
      '/recommend',
    );
    expect(screen.queryByText(/딱 맞는 채널이에요/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('recommend-result-tutorial-gate')).not.toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /저장|비교하기/ })).not.toBeInTheDocument();
  });

  it.each(['서버 응답', '온보딩 캐시'])(
    '%s 사용 시 같은 추천을 중복 조회하지 않는다',
    async (source) => {
      const client = createQueryClient();
      client.setDefaultOptions({ queries: { staleTime: 60_000 } });
      const requested = vi.fn<() => void>();
      const result = { success: true, data: [apiRecommendation], code: null, error: null };
      const options = getRecommendationsOptions({
        query: { onboardingId: RECOMMENDATION_ONBOARDING_ID },
      });
      server.use(
        http.get(/\/api\/v1\/recommendations$/, () => {
          requested();
          return HttpResponse.json(result);
        }),
      );
      if (source === '온보딩 캐시') {
        await client.fetchQuery(options);
      }
      renderWithProviders(
        <Suspense fallback="loading">
          <RecommendResultWithRecommendations
            isGuest={false}
            onboardingId={RECOMMENDATION_ONBOARDING_ID}
            initialData={source === '서버 응답' ? result : undefined}
          />
        </Suspense>,
        client,
      );
      expect(
        await screen.findByRole('article', { name: apiRecommendation.channelName }),
      ).toBeVisible();
      expect(
        client.isFetching({
          queryKey: options.queryKey,
        }),
      ).toBe(0);
      expect(requested).toHaveBeenCalledTimes(source === '온보딩 캐시' ? 1 : 0);
    },
  );

  it.each(['cards', 'empty'])('실패 후 같은 ID로 재요청해 %s 상태로 복구한다', async (outcome) => {
    const user = userEvent.setup();
    const requests: string[] = [];
    server.use(
      http.get(/\/api\/v1\/recommendations$/, ({ request }) => {
        requests.push(new URL(request.url).searchParams.get('onboardingId') ?? '');
        if (requests.length === 1) {
          return HttpResponse.error();
        }
        if (requests.length === 2) {
          return HttpResponse.json({ success: false, data: null }, { status: 500 });
        }
        return HttpResponse.json({
          success: true,
          data: outcome === 'cards' ? [apiRecommendation] : [],
        });
      }),
    );
    renderWithProviders(
      <RecommendResultWithRecommendations
        isGuest={false}
        onboardingId={RECOMMENDATION_ONBOARDING_ID}
      />,
    );
    for (const attempt of [1, 2]) {
      const retry = await screen.findByRole('button', { name: '다시 시도' });
      expect(requests).toHaveLength(attempt);
      await user.click(retry);
    }
    const recovered =
      outcome === 'cards'
        ? await screen.findByRole('article', { name: apiRecommendation.channelName })
        : await screen.findByText('조건에 맞는 채널이 없어요');
    expect(recovered).toBeVisible();
    expect(requests).toEqual(Array(3).fill(RECOMMENDATION_ONBOARDING_ID));
  });

  it('starts with a disabled 0/3 comparison CTA', () => {
    renderRecommendResultPage();

    expect(screen.getByRole('button', { name: '추천받은 채널로 비교하기 (0/3)' })).toBeDisabled();
  });

  it('shows match rate text', () => {
    renderRecommendResultPage();

    expect(screen.getByText('적합도 88%')).toBeInTheDocument();
    expect(screen.getByText('적합도 74%')).toBeInTheDocument();
    expect(screen.getByText('적합도 66%')).toBeInTheDocument();
  });

  it.each([
    { label: '로그인 사용자', isGuest: false },
    { label: '게스트', isGuest: true },
  ])('$label의 추천 결과 화면에 튜토리얼 게이트를 연결한다', async ({ isGuest }) => {
    renderRecommendResultWithRecommendations(undefined, { isGuest });

    expect(await screen.findByTestId('recommend-result-tutorial-gate')).toBeInTheDocument();
  });

  it('공통 결과 화면만 렌더링할 때는 튜토리얼을 노출하지 않는다', () => {
    renderRecommendResultPage();

    expect(screen.queryByTestId('recommend-result-tutorial-gate')).not.toBeInTheDocument();
  });

  it('두 개부터 비교 링크를 제공하고 세 개에서 하나를 빼도 유지한다', async () => {
    const user = userEvent.setup();
    renderRecommendResultPage();

    const naverCheckbox = getSelectionCheckbox('네이버 검색 광고');
    await user.click(naverCheckbox);

    const naverCard = screen.getByRole('article', { name: '네이버 검색 광고' });
    expect(naverCheckbox).toHaveAttribute('aria-checked', 'true');
    expect(within(naverCard).getByTestId('recommend-channel-selection-outline')).toBeVisible();
    expect(screen.getByRole('button', { name: '추천받은 채널로 비교하기 (1/3)' })).toBeDisabled();

    await user.click(getSelectionCheckbox('유튜브 검색 광고'));

    expect(screen.getByRole('link', { name: '추천받은 채널로 비교하기 (2/3)' })).toBeEnabled();

    await user.click(getSelectionCheckbox('카카오 검색 광고'));
    expect(screen.getByRole('link', { name: '추천받은 채널로 비교하기 (3/3)' })).toBeEnabled();

    await user.click(naverCheckbox);
    expect(screen.getByRole('link', { name: '추천받은 채널로 비교하기 (2/3)' })).toBeEnabled();
  });

  it('shows a toast instead of adding a fourth channel', async () => {
    const user = userEvent.setup();
    renderRecommendResultPage();

    for (const checkbox of screen
      .getAllByRole('checkbox', { name: /비교 목록 선택/ })
      .slice(0, 3)) {
      await user.click(checkbox);
    }

    await user.click(screen.getAllByRole('checkbox', { name: /비교 목록 선택/ })[3]);

    expect(showWarningToastMock).toHaveBeenCalledWith('채널 비교는 최대 3개까지 선택 가능해요.', {
      id: 'recommend-comparison-limit',
    });
    expect(screen.getByRole('link', { name: '추천받은 채널로 비교하기 (3/3)' })).toBeEnabled();
  });

  it('선택한 채널 ID를 담은 비교 링크를 제공한다', async () => {
    const user = userEvent.setup();
    renderRecommendResultPage();

    for (const checkbox of screen
      .getAllByRole('checkbox', { name: /비교 목록 선택/ })
      .slice(0, 3)) {
      await user.click(checkbox);
    }

    expect(screen.getByRole('link', { name: '추천받은 채널로 비교하기 (3/3)' })).toHaveAttribute(
      'href',
      '/compare/result?channels=naver-search-ad,youtube-ad,kakao-business',
    );
  });

  it('추천 결과의 onboarding ID를 포함해 비교 결과 페이지를 연다', async () => {
    const user = userEvent.setup();
    renderRecommendResultWithRecommendations(apiRecommendations);

    await user.click(
      await screen.findByRole('checkbox', { name: '네이버 검색 광고 비교 목록 선택' }),
    );
    await user.click(screen.getByRole('checkbox', { name: '유튜브 검색 광고 비교 목록 선택' }));
    expect(screen.getByRole('link', { name: '추천받은 채널로 비교하기 (2/3)' })).toHaveAttribute(
      'href',
      '/compare/result?channels=channel-naver,channel-youtube&onboardingId=onboarding-87',
    );
    await user.click(screen.getByRole('checkbox', { name: '카카오 검색 광고 비교 목록 선택' }));
    expect(screen.getByRole('link', { name: '추천받은 채널로 비교하기 (3/3)' })).toHaveAttribute(
      'href',
      '/compare/result?channels=channel-naver,channel-youtube,channel-kakao&onboardingId=onboarding-87',
    );
  });

  it('opens channel details from the more button but not from card selection', async () => {
    const user = userEvent.setup();
    mockChannelDetail();
    renderRecommendResultPage();

    await user.click(getSelectionCheckbox('네이버 검색 광고'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '네이버 검색 광고 상세 정보 열기' }));
    expect(await screen.findByRole('dialog', { name: '네이버 검색 광고' })).toBeVisible();
  });

  it('includes onboardingId when opening details from a recommendation result', async () => {
    const user = userEvent.setup();
    let requestedUrl: URL | undefined;

    mockChannelDetail((url) => {
      requestedUrl = url;
    });

    renderWithProviders(
      <RecommendResultPage
        headerAction={null}
        channels={[recommendationChannel]}
        onboardingId={RECOMMENDATION_ONBOARDING_ID}
      />,
    );

    await user.click(screen.getByRole('button', { name: '네이버 검색 광고 상세 정보 열기' }));

    expect(await screen.findByRole('dialog', { name: '네이버 검색 광고' })).toBeVisible();
    expect(requestedUrl?.searchParams.get('onboardingId')).toBe(RECOMMENDATION_ONBOARDING_ID);
  });

  it('shows the CPC explanation tooltip on hover', async () => {
    const user = userEvent.setup();
    renderRecommendResultPage();

    const infoButton = screen.getByRole('button', { name: '추천 결과 안내' });
    await user.hover(infoButton);

    expect(await screen.findByRole('tooltip')).toHaveTextContent('클릭 1회당 비용이란?');
    expect(screen.getByRole('tooltip')).toHaveTextContent(
      '광고 클릭당 비용(CPC)을 말해요. 채소집에서는 쉬운 비교를 위해 단위를 모두 클릭 수 기준으로 통일했어요.',
    );
  });

  it('shows the cheapest CPC tooltip on the channel marked as lowest', () => {
    renderRecommendResultPage();

    const lowestCpcChannel = screen.getByRole('article', { name: '카카오 검색 광고' });
    const tooltipText = within(lowestCpcChannel).getByText('클릭당 비용이 가장 낮아요');

    expect(tooltipText).toBeVisible();
    expect(
      within(screen.getByRole('article', { name: '네이버 검색 광고' })).queryByText(
        '클릭당 비용이 가장 낮아요',
      ),
    ).not.toBeInTheDocument();
  });

  it('blurs the top two cards and provides login links for guests', () => {
    renderRecommendResultPage({ isGuest: true });

    const loginLinks = screen.getAllByRole('link', { name: '로그인하기' });
    const lockedArticle = screen.getByRole('article', { name: '네이버 검색 광고' });

    expect(loginLinks).toHaveLength(2);
    expect(loginLinks[0]).toHaveAttribute('href', '/login?returnTo=%2Frecommend%2Fonboarding-87');
    expect(lockedArticle).toHaveTextContent('전체 결과를 볼 수 있어요');
    expect(
      within(lockedArticle).queryByRole('button', {
        name: '네이버 검색 광고 상세 정보 열기',
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '카카오 검색 광고 상세 정보 열기' }),
    ).toBeInTheDocument();
  });

  it('saves recommendation results with the onboarding id and disables the button while pending', async () => {
    const user = userEvent.setup();
    const saveResponseGate = createDeferred<void>();
    let requestBody: unknown;

    server.use(
      http.post(/\/api\/v1\/recommendations$/, async ({ request }) => {
        requestBody = await request.json();
        await saveResponseGate.promise;

        return HttpResponse.json(
          {
            success: true,
            data: {
              onboardingId: RECOMMENDATION_ONBOARDING_ID,
              channelCount: 1,
              items: [apiRecommendation],
            },
          },
          { status: 201 },
        );
      }),
    );

    renderRecommendResultWithRecommendations();

    const saveButton = await screen.findByRole('button', { name: '결과 저장하기' });

    await user.click(saveButton);

    await waitFor(() => {
      expect(requestBody).toEqual({
        onboardingId: RECOMMENDATION_ONBOARDING_ID,
        serviceName: '채소집',
      });
    });
    expect(screen.getByRole('button', { name: '저장 중' })).toBeDisabled();

    saveResponseGate.resolve(undefined);

    expect(await screen.findByRole('button', { name: '저장 완료' })).toBeDisabled();
    expect(trackMock.mock.calls).toEqual([
      ['result_save_attempted', { result_type: 'recommendation', is_logged_in: true }],
      ['result_save_submitted', { result_type: 'recommendation' }],
      ['recommendation_result_saved', { onboarding_migrated: false }],
    ]);
  });

  it.each(['ONB-007', 'ERR'])(
    '%s 복구 대상이 아니면 실패를 한 번 기록하고 경고를 표시한다',
    async (code) => {
      const user = userEvent.setup();
      if (code !== 'ONB-007') {
        useRecommendOnboardingStore.setState({ answer: onboardingAnswer });
      }

      server.use(
        http.post(/\/api\/v1\/recommendations$/, () => {
          return HttpResponse.json(
            {
              success: false,
              error: {
                code,
                message: '저장할 추천 결과를 찾을 수 없어요.',
              },
            },
            { status: 404 },
          );
        }),
      );

      renderRecommendResultWithRecommendations();

      await user.click(await screen.findByRole('button', { name: '결과 저장하기' }));

      await waitFor(() => {
        expect(showWarningToastMock).toHaveBeenCalledWith('저장할 추천 결과를 찾을 수 없어요.', {
          id: 'recommend-result-save-error',
        });
      });
      expect(screen.getByRole('button', { name: '결과 저장하기' })).toBeEnabled();
      expect(trackMock.mock.calls).toEqual([
        ['result_save_attempted', { result_type: 'recommendation', is_logged_in: true }],
        ['result_save_submitted', { result_type: 'recommendation' }],
        ['recommendation_save_fail', { channel_count: 1, error_code: 'unknown' }],
      ]);
    },
  );

  it.each(['이관', '재저장'])(
    'ONB-007 복구 중 %s 실패는 최종 실패 한 건으로 기록한다',
    async (stage) => {
      const user = userEvent.setup();
      let saves = 0;
      const failure = () =>
        HttpResponse.json(
          { success: false, error: { code: 'ERR', message: 'private@example.com' } },
          { status: 500 },
        );
      useRecommendOnboardingStore.setState({ answer: onboardingAnswer });
      server.use(
        http.post(/\/api\/v1\/recommendations$/, () => {
          saves += 1;
          if (saves === 1) {
            return HttpResponse.json(
              { success: false, error: { code: 'ONB-007', message: '온보딩 정보가 없습니다.' } },
              { status: 404 },
            );
          }
          return failure();
        }),
        http.post(/\/api\/v1\/onboarding$/, () =>
          stage === '이관'
            ? failure()
            : HttpResponse.json({
                success: true,
                data: {
                  onboardingId: 'onboarding-authenticated',
                  createdAt: '2026-08-22T00:00:00Z',
                },
              }),
        ),
      );

      renderRecommendResultWithRecommendations();
      await user.click(await screen.findByRole('button', { name: '결과 저장하기' }));

      await waitFor(() => expect(showWarningToastMock).toHaveBeenCalledOnce());
      expect(saves).toBe(stage === '이관' ? 1 : 2);
      expect(trackMock.mock.calls).toEqual([
        ['result_save_attempted', { result_type: 'recommendation', is_logged_in: true }],
        ['result_save_submitted', { result_type: 'recommendation' }],
        ['recommendation_save_fail', { channel_count: 1, error_code: 'unknown' }],
      ]);
    },
  );

  it('re-submits a guest onboarding under the logged-in account before retrying the save', async () => {
    const user = userEvent.setup();
    let saveRequestCount = 0;
    let onboardingRequestBody: unknown;
    let saveRequestBodies: unknown[] = [];

    useRecommendOnboardingStore.setState({ answer: onboardingAnswer });
    server.use(
      http.post(/\/api\/v1\/recommendations$/, async ({ request }) => {
        saveRequestCount += 1;
        saveRequestBodies = [...saveRequestBodies, await request.json()];

        if (saveRequestCount === 1) {
          return HttpResponse.json(
            {
              success: false,
              data: null,
              error: {
                code: 'ONB-007',
                message: '온보딩 정보가 없습니다.',
                fieldErrors: [],
              },
              code: null,
            },
            { status: 404 },
          );
        }

        return HttpResponse.json(
          {
            success: true,
            data: {
              onboardingId: 'onboarding-authenticated',
              channelCount: 1,
              items: [apiRecommendation],
            },
            error: null,
            code: null,
          },
          { status: 201 },
        );
      }),
      http.post(/\/api\/v1\/onboarding$/, async ({ request }) => {
        onboardingRequestBody = await request.json();

        return HttpResponse.json(
          {
            success: true,
            data: {
              onboardingId: 'onboarding-authenticated',
              createdAt: '2026-08-22T00:00:00Z',
            },
            error: null,
            code: null,
          },
          { status: 201 },
        );
      }),
    );

    renderRecommendResultWithRecommendations();

    await user.click(await screen.findByRole('button', { name: '결과 저장하기' }));

    expect(await screen.findByRole('button', { name: '저장 완료' })).toBeDisabled();
    expect(onboardingRequestBody).toMatchObject({
      serviceName: '채소집',
      industry: 'SHOPPING_COMMERCE',
    });
    expect(saveRequestBodies).toEqual([
      { onboardingId: RECOMMENDATION_ONBOARDING_ID, serviceName: '채소집' },
      { onboardingId: 'onboarding-authenticated', serviceName: '채소집' },
    ]);
    expect(trackMock.mock.calls).toEqual([
      ['result_save_attempted', { result_type: 'recommendation', is_logged_in: true }],
      ['result_save_submitted', { result_type: 'recommendation' }],
      ['recommendation_result_saved', { onboarding_migrated: true }],
    ]);
  });

  it('uses the migrated onboarding id for details and comparison without refetching recommendations', async () => {
    const user = userEvent.setup();
    let saveRequestCount = 0;
    let recommendationRequestCount = 0;
    let detailRequestUrl: URL | undefined;

    useRecommendOnboardingStore.setState({ answer: onboardingAnswer });
    server.use(
      http.get(/\/api\/v1\/recommendations$/, () => {
        recommendationRequestCount += 1;

        return HttpResponse.json({
          success: true,
          data: apiRecommendations,
        });
      }),
      http.post(/\/api\/v1\/recommendations$/, async ({ request }) => {
        saveRequestCount += 1;
        await request.json();

        if (saveRequestCount === 1) {
          return HttpResponse.json(
            {
              success: false,
              data: null,
              error: { code: 'ONB-007', message: '온보딩 정보가 없습니다.', fieldErrors: [] },
              code: null,
            },
            { status: 404 },
          );
        }

        return HttpResponse.json(
          {
            success: true,
            data: {
              onboardingId: 'onboarding-authenticated',
              channelCount: 1,
              items: [apiRecommendation],
            },
            error: null,
            code: null,
          },
          { status: 201 },
        );
      }),
      http.post(/\/api\/v1\/onboarding$/, () =>
        HttpResponse.json(
          {
            success: true,
            data: {
              onboardingId: 'onboarding-authenticated',
              createdAt: '2026-08-22T00:00:00Z',
            },
            error: null,
            code: null,
          },
          { status: 201 },
        ),
      ),
      http.get(/\/api\/v1\/channels\/[^/]+$/, ({ request }) => {
        detailRequestUrl = new URL(request.url);

        return HttpResponse.json({
          success: true,
          data: createChannelDetailResponse(),
        });
      }),
    );

    renderWithProviders(
      <Suspense fallback={<div>loading</div>}>
        <RecommendResultWithRecommendations
          isGuest={false}
          onboardingId={RECOMMENDATION_ONBOARDING_ID}
        />
      </Suspense>,
    );
    await user.click(await screen.findByRole('button', { name: '결과 저장하기' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '저장 완료' })).toBeDisabled();
    });

    for (const checkbox of screen
      .getAllByRole('checkbox', { name: /비교 목록 선택/ })
      .slice(0, 3)) {
      await user.click(checkbox);
    }
    expect(screen.getByRole('link', { name: '추천받은 채널로 비교하기 (3/3)' })).toHaveAttribute(
      'href',
      '/compare/result?channels=channel-naver,channel-youtube,channel-kakao&onboardingId=onboarding-authenticated',
    );

    await user.click(screen.getByRole('button', { name: '네이버 검색 광고 상세 정보 열기' }));
    await screen.findByRole('dialog', { name: '네이버 검색 광고' });
    expect(detailRequestUrl?.searchParams.get('onboardingId')).toBe('onboarding-authenticated');
    expect(recommendationRequestCount).toBe(1);
  });
});

describe('RecommendSavedResultPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('비교 선택과 CTA 없이 저장된 추천을 보여주고 채널 상세는 열 수 있다', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(/\/api\/v1\/recommendations\/saved-1$/, () =>
        HttpResponse.json({ success: true, data: apiRecommendations }),
      ),
    );
    mockChannelDetail();
    renderWithProviders(<RecommendSavedResultPage recommendationId="saved-1" />);

    const card = await screen.findByRole('article', { name: '네이버 검색 광고' });
    expect(within(card).getByText('적합도 88%')).toBeInTheDocument();
    expect(screen.queryByText(/추천받은 채널로 비교하기/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /비교하기/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /비교하기/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { hidden: true })).not.toBeInTheDocument();
    expect(screen.queryByTestId('recommend-channel-select-indicator')).not.toBeInTheDocument();
    expect(screen.queryByTestId('recommend-channel-selection-outline')).not.toBeInTheDocument();

    await user.click(within(card).getByRole('button', { name: '네이버 검색 광고 상세 정보 열기' }));
    expect(await screen.findByRole('dialog', { name: '네이버 검색 광고' })).toBeVisible();
  });
});
