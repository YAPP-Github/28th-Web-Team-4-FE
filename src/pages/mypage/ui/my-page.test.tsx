import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import { authSessionQueryKey } from '@/features/auth/session/model/auth-session-query';
import { CATEGORY_OPTION_LIST } from '@/features/ad-onboarding/model/common-onboarding-options';
import type * as MyOnboardingTagModule from '@/pages/mypage/api/use-my-onboarding-tag';
import type {
  MyOnboardingTagResponse,
  UserProfileResponse,
} from '@/shared/api/generated/types.gen';
import type { ShowToastOptions } from '@/shared/ui/toast';

import { MyPage } from './my-page';

type LogoutOptions = {
  onSuccess?: () => void;
};

type WithdrawOptions = {
  onError?: () => void;
  onSuccess?: () => void;
};

const {
  logoutMock,
  onboardingTagQueryMock,
  replaceMock,
  refreshMock,
  showToastMock,
  withdrawMock,
  withdrawOptions,
} = vi.hoisted(() => ({
  logoutMock: vi.fn<(options?: LogoutOptions) => void>(),
  onboardingTagQueryMock: vi.fn<() => { data?: MyOnboardingTagResponse; isPending?: boolean }>(),
  replaceMock: vi.fn<(href: string) => void>(),
  refreshMock: vi.fn<() => void>(),
  showToastMock: vi.fn<(options: ShowToastOptions) => void>(),
  withdrawMock: vi.fn<() => void>(),
  withdrawOptions: [] as WithdrawOptions[],
}));

const fetchMock = vi.fn<typeof fetch>();

const DEFAULT_PROFILE: UserProfileResponse = {
  nickname: 'YAPP',
  email: 'Web4team@naver.com',
  companyName: 'YAPP',
  occupation: 'DESIGN' as const,
};

const DEFAULT_ONBOARDING_TAG: MyOnboardingTagResponse = {
  hasOnboarding: false,
  onboardingId: null,
  serviceName: null,
  industry: 'OTHERS',
  serviceType: 'OTHER',
  targetAgeBands: [],
  campaignObjective: 'AWARENESS',
  budgetMin: null,
  budgetMax: null,
  period: 'M1',
  adExperience: 'NONE',
};

const ACTIVE_ONBOARDING_TAG: MyOnboardingTagResponse = {
  ...DEFAULT_ONBOARDING_TAG,
  hasOnboarding: true,
  onboardingId: 'onboarding-1',
  serviceName: '채소집',
  industry: 'SHOPPING_COMMERCE',
  serviceType: 'WEB',
  targetAgeBands: ['AGE_30S', 'AGE_40S'],
  campaignObjective: 'CONVERSION',
  budgetMin: 500_000,
  budgetMax: 500_000,
};

function createProfileResponse(profile = DEFAULT_PROFILE): Response {
  return new Response(
    JSON.stringify({
      success: true,
      data: profile,
      error: null,
      code: null,
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
}

function createOnboardingTagResponse(tag = ACTIVE_ONBOARDING_TAG): Response {
  return new Response(
    JSON.stringify({
      success: true,
      data: tag,
      error: null,
      code: null,
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
}

type MyPageRenderOptions = Omit<Parameters<typeof MyPage>[0], 'isLoggedIn'>;

function renderMyPage(isLoggedIn: boolean, options: MyPageRenderOptions = {}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  queryClient.setQueryData(authSessionQueryKey, {
    authenticated: true,
    accessTokenExpiresAt: Date.now() + 60_000,
  });

  const renderResult = render(
    <QueryClientProvider client={queryClient}>
      <MyPage isLoggedIn={isLoggedIn} {...options} />
    </QueryClientProvider>,
  );

  return { queryClient, ...renderResult };
}

/** 온보딩 태그를 실제 query cache로 읽어, 저장 응답이 화면에 반영되는 흐름을 확인한다. */
async function renderMyPageWithTagQuery(
  tag: MyOnboardingTagResponse,
  saveTag: () => Promise<Response>,
): Promise<void> {
  const { useMyOnboardingTag } = await vi.importActual<typeof MyOnboardingTagModule>(
    '@/pages/mypage/api/use-my-onboarding-tag',
  );
  onboardingTagQueryMock.mockImplementation(() => useMyOnboardingTag());
  fetchMock.mockImplementation((input, init) => {
    if (init?.method === 'PUT') {
      return saveTag();
    }

    return Promise.resolve(
      input === '/api/users/me/onboarding-tags'
        ? createOnboardingTagResponse(tag)
        : createProfileResponse(),
    );
  });
  renderMyPage(true);
  await screen.findByText('#쇼핑·커머스');
}

async function openAdsConditionEditDialog(
  user: ReturnType<typeof userEvent.setup>,
): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: '수정하기' }));

  return screen.findByRole('dialog', { name: '내 광고 조건' });
}

async function pasteBudget(
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  name: '최소 예산' | '최대 예산',
  value: string,
): Promise<void> {
  const input = within(dialog).getByRole('spinbutton', { name });
  await user.clear(input);
  await user.paste(value);
  await user.tab();
}

async function selectCondition(
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  name: '서비스 형태' | '광고 목표',
  option: string,
): Promise<void> {
  await user.click(within(dialog).getByRole('combobox', { name }));
  await user.click(await screen.findByRole('option', { name: option }));
}

function expectTagSaveRequested(body: string): void {
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/backend/api/v1/onboarding/me/tags',
    expect.objectContaining({ method: 'PUT', body: expect.stringContaining(body) }),
  );
}

function expectNoTagSaveRequested(): void {
  expect(fetchMock).not.toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ method: 'PUT' }),
  );
}

function expectBudget(dialog: HTMLElement, minBudget: number, maxBudget: number): void {
  expect(within(dialog).getByRole('spinbutton', { name: '최소 예산' })).toHaveValue(minBudget);
  expect(within(dialog).getByRole('spinbutton', { name: '최대 예산' })).toHaveValue(maxBudget);
}

vi.mock('@/features/auth/session/model/use-logout', () => ({
  useLogout: () => ({
    logout: logoutMock,
    isPending: false,
    errorMessage: undefined,
  }),
}));

vi.mock('@/features/auth/session/model/use-withdraw', () => ({
  useWithdraw: (options: WithdrawOptions = {}) => {
    withdrawOptions.push(options);

    return {
      withdraw: withdrawMock,
      resetError: vi.fn<() => void>(),
      isPending: false,
      errorMessage: undefined,
    };
  },
}));

vi.mock('@/pages/mypage/api/use-my-onboarding-tag', () => ({
  useMyOnboardingTag: onboardingTagQueryMock,
}));

vi.mock('@/shared/ui/toast', () => ({
  showToast: showToastMock,
  showWarningToast:
    vi.fn<
      (description: string, options?: Omit<ShowToastOptions, 'description' | 'type'>) => void
    >(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock, refresh: refreshMock }),
}));

describe('MyPage', () => {
  beforeEach(() => {
    fetchMock.mockResolvedValue(createProfileResponse());
    vi.stubGlobal('fetch', fetchMock);
    onboardingTagQueryMock.mockReset();
    onboardingTagQueryMock.mockReturnValue({ data: DEFAULT_ONBOARDING_TAG });
    logoutMock.mockReset();
    replaceMock.mockReset();
    refreshMock.mockReset();
    showToastMock.mockReset();
    withdrawMock.mockReset();
    withdrawOptions.length = 0;
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it('renders the guest profile state and login CTA', () => {
    renderMyPage(false);

    expect(
      screen.getByRole('heading', { name: '내 정보와 저장된 추천 결과를 관리해요' }),
    ).toBeVisible();
    expect(screen.getByRole('heading', { name: '내 정보' })).toBeVisible();
    expect(screen.getByText('로그인이 필요해요')).toBeVisible();
    expect(screen.getByRole('button', { name: '로그인하기' })).toHaveAttribute('href', '/login');
    expect(screen.queryByText('YAPP')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '내 정보 수정' })).not.toBeInTheDocument();
    expect(screen.queryByText('로그아웃')).not.toBeInTheDocument();
  });

  it('renders the authenticated profile state and account actions', async () => {
    renderMyPage(true);

    expect(await screen.findAllByText('YAPP')).toHaveLength(2);
    expect(await screen.findByText('Web4team@naver.com')).toBeVisible();
    expect(await screen.findByText('디자인')).toBeVisible();
    expect(await screen.findByRole('button', { name: '내 정보 수정' })).toBeVisible();
    expect(screen.getByRole('button', { name: '채널 추천받기' })).toHaveAttribute(
      'href',
      '/recommend',
    );
    expect(await screen.findByRole('button', { name: '로그아웃' })).toBeVisible();
    expect(await screen.findByRole('button', { name: '탈퇴하기' })).toBeVisible();
    expect(screen.queryByText('로그인이 필요해요')).not.toBeInTheDocument();
  });

  it('opens the profile edit modal and saves updated profile data', async () => {
    const user = userEvent.setup();
    const updatedProfile = {
      ...DEFAULT_PROFILE,
      companyName: '새 회사',
      occupation: 'DEVELOPMENT' as const,
    };
    fetchMock
      .mockReset()
      .mockResolvedValueOnce(createProfileResponse())
      .mockResolvedValueOnce(createProfileResponse(updatedProfile));

    renderMyPage(true);

    await waitFor(() => expect(screen.getByRole('button', { name: '내 정보 수정' })).toBeEnabled());
    const editButton = screen.getByRole('button', { name: '내 정보 수정' });
    await user.click(editButton);

    const dialog = await screen.findByRole('dialog', { name: '프로필 수정' });
    expect(within(dialog).getByRole('textbox', { name: '회사' })).toHaveValue('YAPP');
    expect(within(dialog).getByRole('combobox', { name: '직무' })).toHaveTextContent('디자인');

    await user.clear(within(dialog).getByRole('textbox', { name: '회사' }));
    await user.type(within(dialog).getByRole('textbox', { name: '회사' }), '새 회사');
    await user.click(within(dialog).getByRole('combobox', { name: '직무' }));
    await user.click(await screen.findByRole('option', { name: '개발' }));
    await user.click(within(dialog).getByRole('button', { name: '저장하기' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/users/me',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ companyName: '새 회사', occupation: 'DEVELOPMENT' }),
      }),
    );
    expect(showToastMock).toHaveBeenCalledWith({
      id: 'profile-update-success',
      description: '저장했어요',
      timeout: 3000,
      type: 'success',
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: '프로필 수정' })).not.toBeInTheDocument();
    });
    expect(screen.getByText('새 회사')).toBeVisible();
    expect(screen.getByText('개발')).toBeVisible();
  });

  it('shows the same occupation label as signup on the profile card', async () => {
    fetchMock.mockResolvedValue(
      createProfileResponse({ ...DEFAULT_PROFILE, occupation: 'MANAGEMENT' }),
    );

    renderMyPage(true);

    expect(await screen.findByText('인사')).toBeVisible();
  });

  it('shows the same occupation label as signup in the profile edit modal', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      createProfileResponse({ ...DEFAULT_PROFILE, occupation: 'MANAGEMENT' }),
    );

    renderMyPage(true);

    await waitFor(() => expect(screen.getByRole('button', { name: '내 정보 수정' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: '내 정보 수정' }));

    const dialog = await screen.findByRole('dialog', { name: '프로필 수정' });
    const occupationSelect = within(dialog).getByRole('combobox', { name: '직무' });
    expect(occupationSelect).toHaveTextContent('인사');

    await user.click(occupationSelect);
    expect(await screen.findByRole('option', { name: '인사' })).toBeVisible();
  });

  it('renders the empty states for saved comparison and simulation results', async () => {
    const user = userEvent.setup();
    renderMyPage(true);

    await user.click(screen.getByRole('tab', { name: '채널 비교' }));

    expect(screen.getByText('아직 저장된 비교 결과가 없어요')).toBeVisible();
    expect(screen.getByRole('button', { name: '채널 비교하기' })).toHaveAttribute(
      'href',
      '/compare',
    );
    expect(screen.queryByText('아직 저장된 추천 결과가 없어요')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: '예산 시뮬레이션' }));

    expect(screen.getByText('아직 저장된 시뮬레이션 결과가 없어요')).toBeVisible();
    expect(screen.getByRole('button', { name: '시뮬레이션 하기' })).toHaveAttribute(
      'href',
      '/simulator',
    );
  });

  it('renders saved comparison and simulation results in their tabs', async () => {
    const user = userEvent.setup();

    renderMyPage(true, {
      savedComparisons: [
        {
          id: 'comparison-1',
          title: '채소집',
          savedAt: '2026년 8월 18일',
          channelNames: ['네이버 검색광고', '메타 광고'],
        },
      ],
      savedSimulations: [
        {
          id: 'simulation-1',
          title: '예산 시뮬레이션',
          savedAt: '2026년 8월 17일',
          channelNames: ['카카오모먼트'],
        },
      ],
    });

    await user.click(screen.getByRole('tab', { name: '채널 비교' }));

    expect(screen.getByRole('heading', { name: '채소집' })).toBeVisible();
    expect(screen.getByText('마지막 비교 : 2026년 8월 18일')).toBeVisible();
    expect(screen.getByText('네이버 검색광고')).toBeVisible();
    expect(screen.getByRole('link', { name: '채소집 저장된 채널 비교 결과' })).toHaveAttribute(
      'href',
      '/compare/saved/comparison-1',
    );

    await user.click(screen.getByRole('tab', { name: '예산 시뮬레이션' }));

    expect(screen.getByRole('heading', { name: '예산 시뮬레이션' })).toBeVisible();
    expect(screen.getByText('마지막 시뮬레이션 : 2026년 8월 17일')).toBeVisible();
    expect(screen.getByText('카카오모먼트')).toBeVisible();
    expect(
      screen.getByRole('link', { name: '예산 시뮬레이션 저장된 시뮬레이션 결과' }),
    ).toHaveAttribute('href', '/simulator/saved/simulation-1');
  });

  it('renders the ad conditions and saved recommendations when onboarding exists', () => {
    renderMyPage(true, {
      adsCondition: {
        tags: ['쇼핑·커머스', '#웹 서비스', '30대, 40대', '구매 전환', '50만 원', '1개월'],
      },
      savedRecommendations: [
        {
          id: 'recommendation-1',
          title: '채소집',
          lastRecommendedAt: '2026.06.12',
          channelNames: ['네이버 검색광고', '메타 광고', '카카오모먼트'],
        },
        {
          id: 'recommendation-2',
          title: '사이드 프로젝트 B',
          lastRecommendedAt: '2026년 5월 23일',
          channelNames: ['유튜브', '인스타그램', '카카오모먼트'],
        },
        {
          id: 'recommendation-3',
          title: '사이드 프로젝트 C',
          lastRecommendedAt: '2026년 5월 22일',
          channelNames: ['유튜브', '인스타그램', '카카오모먼트'],
        },
        {
          id: 'recommendation-4',
          title: '네 번째 프로젝트',
          lastRecommendedAt: '2026년 5월 21일',
          channelNames: ['유튜브'],
        },
      ],
    });

    expect(screen.getByRole('heading', { name: '내 광고 조건' })).toBeVisible();
    expect(screen.getByText('#쇼핑·커머스')).toBeVisible();
    expect(screen.getByText('#웹 서비스')).toBeVisible();
    expect(screen.getByRole('button', { name: '수정하기' })).toBeVisible();
    expect(screen.getByRole('link', { name: /더보기/ })).toHaveAttribute(
      'href',
      '/mypage/saved-results',
    );
    expect(screen.getByRole('heading', { name: '채소집' })).toBeVisible();
    expect(screen.getByRole('link', { name: '채소집 저장된 추천 결과' })).toHaveAttribute(
      'href',
      '/recommend/saved/recommendation-1',
    );
    expect(screen.getByText('사이드 프로젝트 B')).toBeVisible();
    expect(screen.getByText('사이드 프로젝트 C')).toBeVisible();
    expect(screen.queryByText('네 번째 프로젝트')).not.toBeInTheDocument();
  });

  it('renders ad conditions from the onboarding tag query when onboarding exists', () => {
    onboardingTagQueryMock.mockReturnValue({ data: ACTIVE_ONBOARDING_TAG });

    renderMyPage(true);

    expect(screen.getByRole('heading', { name: '내 광고 조건' })).toBeVisible();
    expect(screen.getByText('#쇼핑·커머스')).toBeVisible();
    expect(screen.getByText('#웹 서비스')).toBeVisible();
    expect(screen.getByText('#30대, 40대')).toBeVisible();
    expect(screen.getByText('#구매 전환')).toBeVisible();
    expect(screen.getByText('#50만 원')).toBeVisible();
    expect(screen.getByText('#1개월')).toBeVisible();
  });

  it('hides ad conditions when the onboarding tag query has no onboarding', () => {
    renderMyPage(true);

    expect(screen.queryByRole('heading', { name: '내 광고 조건' })).not.toBeInTheDocument();
  });

  it('opens the ad condition edit modal with editable fields', async () => {
    const user = userEvent.setup();
    renderMyPage(true, {
      adsCondition: {
        tags: ['쇼핑·커머스', '#웹 서비스', '30대, 40대', '구매 전환', '50만 원', '1개월'],
      },
    });

    await user.click(screen.getByRole('button', { name: '수정하기' }));

    const dialog = await screen.findByRole('dialog', { name: '내 광고 조건' });
    expect(within(dialog).getByRole('button', { name: '새로 설정하기' })).toBeVisible();
    expect(within(dialog).getByRole('combobox', { name: '업종' })).toHaveTextContent('쇼핑·커머스');
    expect(within(dialog).getByRole('combobox', { name: '서비스 형태' })).toHaveTextContent(
      '웹 서비스',
    );
    expect(within(dialog).getByRole('combobox', { name: '주요 연령대' })).toHaveTextContent(
      '30대, 40대',
    );
    expect(within(dialog).getByRole('combobox', { name: '광고 목표' })).toHaveTextContent(
      '구매 전환',
    );
    expect(within(dialog).getByRole('combobox', { name: '집행 기간' })).toHaveTextContent('1개월');
    expect(within(dialog).getByRole('spinbutton', { name: '최소 예산' })).toHaveValue(50);
    expect(within(dialog).getByRole('spinbutton', { name: '최대 예산' })).toHaveValue(50);
    expect(within(dialog).getByRole('slider', { name: '최소 예산 슬라이더' })).toBeVisible();
    expect(within(dialog).getByRole('slider', { name: '최대 예산 슬라이더' })).toBeVisible();
    expect(within(dialog).getByRole('button', { name: '저장하기' })).toBeVisible();

    await user.click(within(dialog).getByRole('combobox', { name: '업종' }));
    expect(await screen.findByRole('option', { name: '게임' })).toBeVisible();
    expect(await screen.findByRole('option', { name: '쇼핑·커머스' })).toBeVisible();
    await user.click(screen.getByRole('option', { name: '쇼핑·커머스' }));

    await user.click(within(dialog).getByRole('button', { name: '새로 설정하기' }));

    const resetDialog = await screen.findByRole('dialog', { name: '처음부터 다시 설정할까요?' });
    expect(resetDialog).toHaveTextContent('입력했던 광고 조건이 모두 지워지고');
    expect(within(resetDialog).getByRole('button', { name: '다시 설정하기' })).toHaveAttribute(
      'href',
      '/recommend',
    );

    await user.click(within(resetDialog).getByRole('button', { name: '취소' }));
    const reopenedDialog = await screen.findByRole('dialog', { name: '내 광고 조건' });
    await user.click(within(reopenedDialog).getByRole('button', { name: '취소' }));
    expect(screen.queryByRole('dialog', { name: '내 광고 조건' })).not.toBeInTheDocument();
  });

  it('offers every onboarding category and allows returning to the original one', async () => {
    const user = userEvent.setup();
    onboardingTagQueryMock.mockReturnValue({
      data: { ...ACTIVE_ONBOARDING_TAG, industry: 'TRAVEL_ACCOMMODATION' },
    });
    renderMyPage(true);

    await user.click(screen.getByRole('button', { name: '수정하기' }));
    const dialog = await screen.findByRole('dialog', { name: '내 광고 조건' });
    const categoryTrigger = within(dialog).getByRole('combobox', { name: '업종' });
    expect(categoryTrigger).toHaveTextContent('여행·숙박');

    await user.click(categoryTrigger);
    const options = await screen.findAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual(
      CATEGORY_OPTION_LIST.map((option) => option.label),
    );
    expect(screen.getByRole('option', { name: '여행·숙박' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    await user.click(screen.getByRole('option', { name: '게임' }));
    expect(categoryTrigger).toHaveTextContent('게임');

    await user.click(categoryTrigger);
    await user.click(await screen.findByRole('option', { name: '여행·숙박' }));
    expect(categoryTrigger).toHaveTextContent('여행·숙박');
  });

  it('updates ad conditions through the onboarding tag API', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockReset()
      .mockResolvedValueOnce(createProfileResponse())
      .mockResolvedValueOnce(createOnboardingTagResponse());

    renderMyPage(true, {
      adsCondition: {
        tags: ['쇼핑·커머스', '#웹 서비스', '30대, 40대', '구매 전환', '50만 원', '1개월'],
      },
    });

    await waitFor(() => expect(screen.getByRole('button', { name: '수정하기' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: '수정하기' }));
    const dialog = await screen.findByRole('dialog', { name: '내 광고 조건' });

    await user.click(within(dialog).getByRole('button', { name: '저장하기' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/backend/api/v1/onboarding/me/tags',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          industry: 'SHOPPING_COMMERCE',
          serviceType: 'WEB',
          targetAgeBands: ['AGE_30S', 'AGE_40S'],
          campaignObjective: 'CONVERSION',
          budgetMin: 500_000,
          budgetMax: 500_000,
          period: 'M1',
        }),
      }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: '내 광고 조건' })).not.toBeInTheDocument();
    });
  });

  it('shows the saved budget range and a toast right after saving', async () => {
    const user = userEvent.setup();
    await renderMyPageWithTagQuery(ACTIVE_ONBOARDING_TAG, () =>
      Promise.resolve(
        createOnboardingTagResponse({
          ...ACTIVE_ONBOARDING_TAG,
          budgetMin: 2_000_000,
          budgetMax: 10_000_000,
        }),
      ),
    );

    const dialog = await openAdsConditionEditDialog(user);
    await pasteBudget(user, dialog, '최대 예산', '1000');
    await pasteBudget(user, dialog, '최소 예산', '200');
    await user.click(within(dialog).getByRole('button', { name: '저장하기' }));

    expect(await screen.findByText('#200만 원~1,000만 원')).toBeVisible();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/backend/api/v1/onboarding/me/tags',
      expect.objectContaining({
        body: expect.stringContaining('"budgetMin":2000000,"budgetMax":10000000'),
      }),
    );
    expect(showToastMock).toHaveBeenCalledExactlyOnceWith({
      id: 'ads-condition-update-success',
      description: '저장했어요',
      timeout: 3000,
      type: 'success',
    });
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    expectBudget(await openAdsConditionEditDialog(user), 200, 1000);
  });

  it.each([
    { label: '최소 0원', budgetMin: 0, budgetMax: 5_000_000, expected: [0, 500] },
    { label: '최소·최대 동일', budgetMin: 5_000_000, budgetMax: 5_000_000, expected: [500, 500] },
    { label: '모두 0원', budgetMin: 0, budgetMax: 0, expected: [0, 0] },
  ])(
    'opens the edit modal with the saved budget: $label',
    async ({ budgetMin, budgetMax, expected }) => {
      const user = userEvent.setup();
      onboardingTagQueryMock.mockReturnValue({
        data: { ...ACTIVE_ONBOARDING_TAG, budgetMin, budgetMax },
      });
      renderMyPage(true);

      expectBudget(await openAdsConditionEditDialog(user), expected[0], expected[1]);
    },
  );

  it.each(['취소', 'Escape'])('discards unsaved edits when closed with %s', async (closeBy) => {
    const user = userEvent.setup();
    onboardingTagQueryMock.mockReturnValue({
      data: { ...ACTIVE_ONBOARDING_TAG, budgetMax: 5_000_000 },
    });
    renderMyPage(true);

    const dialog = await openAdsConditionEditDialog(user);
    await user.click(within(dialog).getByRole('combobox', { name: '업종' }));
    await user.click(await screen.findByRole('option', { name: '게임' }));
    await pasteBudget(user, dialog, '최소 예산', '200');
    expectBudget(dialog, 200, 500);

    if (closeBy === 'Escape') {
      await user.keyboard('{Escape}');
    } else {
      await user.click(within(dialog).getByRole('button', { name: closeBy }));
    }
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    const reopenedDialog = await openAdsConditionEditDialog(user);
    expect(within(reopenedDialog).getByRole('combobox', { name: '업종' })).toHaveTextContent(
      '쇼핑·커머스',
    );
    expectBudget(reopenedDialog, 50, 500);
  });

  it('keeps edits in progress when the reset confirmation is cancelled', async () => {
    const user = userEvent.setup();
    onboardingTagQueryMock.mockReturnValue({
      data: { ...ACTIVE_ONBOARDING_TAG, budgetMax: 5_000_000 },
    });
    renderMyPage(true);

    const dialog = await openAdsConditionEditDialog(user);
    await pasteBudget(user, dialog, '최소 예산', '200');
    await user.click(within(dialog).getByRole('button', { name: '새로 설정하기' }));
    const resetDialog = await screen.findByRole('dialog', { name: '처음부터 다시 설정할까요?' });
    await user.click(within(resetDialog).getByRole('button', { name: '취소' }));

    expectBudget(await screen.findByRole('dialog', { name: '내 광고 조건' }), 200, 500);
  });

  it('keeps the edit modal open without a toast when saving fails, then clears the error', async () => {
    const user = userEvent.setup();
    await renderMyPageWithTagQuery({ ...ACTIVE_ONBOARDING_TAG, budgetMax: 5_000_000 }, () =>
      Promise.resolve(new Response(null, { status: 500 })),
    );

    const dialog = await openAdsConditionEditDialog(user);
    await pasteBudget(user, dialog, '최소 예산', '200');
    await user.click(within(dialog).getByRole('button', { name: '저장하기' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      '광고 조건을 저장하지 못했어요',
    );
    expectBudget(dialog, 200, 500);
    expect(showToastMock).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: '취소' }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    const reopenedDialog = await openAdsConditionEditDialog(user);
    expect(within(reopenedDialog).queryByRole('alert')).not.toBeInTheDocument();
    expectBudget(reopenedDialog, 50, 500);
  });

  it('ignores Escape while a save is pending', async () => {
    const user = userEvent.setup();
    const save = Promise.withResolvers<Response>();
    await renderMyPageWithTagQuery(ACTIVE_ONBOARDING_TAG, () => save.promise);

    const dialog = await openAdsConditionEditDialog(user);
    await user.click(within(dialog).getByRole('button', { name: '저장하기' }));
    expect(await within(dialog).findByRole('button', { name: '저장 중...' })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(dialog).toBeVisible();
    expect(dialog).not.toHaveAttribute('data-closed');

    save.resolve(createOnboardingTagResponse());
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(showToastMock).toHaveBeenCalledOnce();
  });

  it('opens the service type dropdown with the Figma options', async () => {
    const user = userEvent.setup();
    renderMyPage(true, {
      adsCondition: {
        tags: ['쇼핑·커머스', '#웹 서비스', '30대, 40대', '구매 전환', '50만 원', '1개월'],
      },
    });

    await user.click(screen.getByRole('button', { name: '수정하기' }));
    const dialog = await screen.findByRole('dialog', { name: '내 광고 조건' });

    await user.click(within(dialog).getByRole('combobox', { name: '서비스 형태' }));
    expect(await screen.findAllByRole('option')).toHaveLength(4);
    expect(await screen.findByRole('option', { name: '모바일 앱' })).toBeVisible();
    expect(await screen.findByRole('option', { name: '앱 + 웹 모두' })).toBeVisible();
  });

  it('opens the age range dropdown with checkbox options', async () => {
    const user = userEvent.setup();
    renderMyPage(true, {
      adsCondition: {
        tags: ['쇼핑·커머스', '#웹 서비스', '30대, 40대', '구매 전환', '50만 원', '1개월'],
      },
    });

    await user.click(screen.getByRole('button', { name: '수정하기' }));
    const dialog = await screen.findByRole('dialog', { name: '내 광고 조건' });

    await user.click(within(dialog).getByRole('combobox', { name: '주요 연령대' }));
    expect(await screen.findAllByRole('option')).toHaveLength(6);
    expect(await screen.findByRole('checkbox', { name: '30대 선택' })).toBeChecked();
    expect(await screen.findByRole('checkbox', { name: '40대 선택' })).toBeChecked();
    expect(await screen.findByRole('checkbox', { name: '10대 선택' })).not.toBeChecked();

    await user.click(screen.getByRole('option', { name: /20대/ }));
    expect(screen.getByRole('checkbox', { name: '20대 선택' })).toBeChecked();
    expect(within(dialog).getByRole('combobox', { name: '주요 연령대' })).toHaveTextContent(
      '20대, 30대, 40대',
    );
  });

  it('requires an age range before saving and allows saving after reselection', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockReset()
      .mockResolvedValueOnce(createProfileResponse())
      .mockResolvedValueOnce(createOnboardingTagResponse());
    renderMyPage(true, {
      adsCondition: {
        tags: ['쇼핑·커머스', '#웹 서비스', '30대, 40대', '구매 전환', '50만 원', '1개월'],
      },
    });

    await user.click(screen.getByRole('button', { name: '수정하기' }));
    const dialog = await screen.findByRole('dialog', { name: '내 광고 조건' });
    await user.click(within(dialog).getByRole('combobox', { name: '주요 연령대' }));
    await user.click(await screen.findByRole('option', { name: /30대/ }));
    await user.click(screen.getByRole('option', { name: /40대/ }));
    expect(within(dialog).getByRole('button', { name: '저장하기' })).toBeDisabled();
    expect(within(dialog).getByRole('alert')).toHaveTextContent('주요 연령대를 선택해 주세요');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('option', { name: /20대/ }));
    await user.keyboard('{Escape}');
    await user.click(within(dialog).getByRole('button', { name: '저장하기' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({
        body: expect.stringContaining('"targetAgeBands":["AGE_20S"]'),
      }),
    );
  });

  it('blocks saving a 0/0 budget until a budget is entered', async () => {
    const user = userEvent.setup();
    await renderMyPageWithTagQuery({ ...ACTIVE_ONBOARDING_TAG, budgetMin: 0 }, () =>
      Promise.resolve(createOnboardingTagResponse()),
    );

    const dialog = await openAdsConditionEditDialog(user);
    const saveButton = within(dialog).getByRole('button', { name: '저장하기' });
    const maxBudgetInput = within(dialog).getByRole('spinbutton', { name: '최대 예산' });
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();

    // 입력칸을 벗어나지 않고 바로 저장을 눌러도, 확정된 0원이 저장되지 않아야 한다.
    await user.clear(maxBudgetInput);
    await user.paste('0');
    await user.click(saveButton);

    expect(within(dialog).getByRole('alert')).toHaveTextContent('예산을 입력해 주세요');
    expect(maxBudgetInput).toHaveAccessibleDescription('예산을 입력해 주세요');
    expect(saveButton).toBeDisabled();
    expectNoTagSaveRequested();

    await pasteBudget(user, dialog, '최대 예산', '200');
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
    await user.click(saveButton);

    await waitFor(() => expectTagSaveRequested('"budgetMin":0,"budgetMax":2000000'));
  });

  it('blocks saving when clearing the maximum budget resets both amounts to 0', async () => {
    const user = userEvent.setup();
    await renderMyPageWithTagQuery(ACTIVE_ONBOARDING_TAG, () =>
      Promise.resolve(createOnboardingTagResponse()),
    );

    const dialog = await openAdsConditionEditDialog(user);
    await user.clear(within(dialog).getByRole('spinbutton', { name: '최대 예산' }));
    await user.click(within(dialog).getByRole('button', { name: '저장하기' }));

    expectBudget(dialog, 0, 0);
    expect(within(dialog).getByRole('alert')).toHaveTextContent('예산을 입력해 주세요');
    expect(within(dialog).getByRole('button', { name: '저장하기' })).toBeDisabled();
    expectNoTagSaveRequested();
  });

  it.each([
    { label: '모두 0원', budgetMax: 0 },
    { label: '0원으로 보정되는 금액', budgetMax: 100_000 },
  ])('opens a saved empty budget with the error: $label', async ({ budgetMax }) => {
    const user = userEvent.setup();
    onboardingTagQueryMock.mockReturnValue({
      data: { ...ACTIVE_ONBOARDING_TAG, budgetMin: 0, budgetMax },
    });
    renderMyPage(true);

    const dialog = await openAdsConditionEditDialog(user);
    expectBudget(dialog, 0, 0);
    expect(within(dialog).getByRole('alert')).toHaveTextContent('예산을 입력해 주세요');
    expect(within(dialog).getByRole('button', { name: '저장하기' })).toBeDisabled();
  });

  it('saves a budget with a minimum of 0 and a maximum above 0', async () => {
    const user = userEvent.setup();
    await renderMyPageWithTagQuery(ACTIVE_ONBOARDING_TAG, () =>
      Promise.resolve(createOnboardingTagResponse()),
    );

    const dialog = await openAdsConditionEditDialog(user);
    await pasteBudget(user, dialog, '최소 예산', '0');
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '저장하기' }));

    await waitFor(() => expectTagSaveRequested('"budgetMin":0,"budgetMax":500000'));
  });

  it('keeps saved consecutive age bands when saving without changes', async () => {
    const user = userEvent.setup();
    await renderMyPageWithTagQuery(ACTIVE_ONBOARDING_TAG, () =>
      Promise.resolve(createOnboardingTagResponse()),
    );
    expect(screen.getByText('#30대, 40대')).toBeVisible();

    const dialog = await openAdsConditionEditDialog(user);
    expect(within(dialog).getByRole('combobox', { name: '주요 연령대' })).toHaveTextContent(
      '30대, 40대',
    );
    await user.click(within(dialog).getByRole('button', { name: '저장하기' }));

    await waitFor(() => expectTagSaveRequested('"targetAgeBands":["AGE_30S","AGE_40S"]'));
  });

  it('keeps a saved 0 to 2,000,000 budget when saving without changes', async () => {
    const user = userEvent.setup();
    const tag = { ...ACTIVE_ONBOARDING_TAG, budgetMin: 0, budgetMax: 2_000_000 };
    await renderMyPageWithTagQuery(tag, () => Promise.resolve(createOnboardingTagResponse(tag)));
    expect(screen.getByText('#0원~200만 원')).toBeVisible();

    const dialog = await openAdsConditionEditDialog(user);
    expectBudget(dialog, 0, 200);
    await user.click(within(dialog).getByRole('button', { name: '저장하기' }));

    await waitFor(() => expectTagSaveRequested('"budgetMin":0,"budgetMax":2000000'));
  });

  it.each([
    {
      campaignObjective: 'APP_INSTALL' as const,
      serviceType: '웹 서비스',
      message: "'앱 설치'는 웹 서비스에서 선택할 수 없어요. 광고 목표를 다시 선택해 주세요.",
    },
    {
      campaignObjective: 'IN_APP_ACTION' as const,
      serviceType: '기타',
      message:
        "'인앱 구매·행동'은 기타 서비스에서 선택할 수 없어요. 광고 목표를 다시 선택해 주세요.",
    },
  ])(
    'asks for a new ad goal when $campaignObjective is unavailable for $serviceType',
    async ({ campaignObjective, serviceType, message }) => {
      const user = userEvent.setup();
      await renderMyPageWithTagQuery(
        { ...ACTIVE_ONBOARDING_TAG, serviceType: 'MOBILE_APP', campaignObjective },
        () => Promise.resolve(createOnboardingTagResponse()),
      );

      const dialog = await openAdsConditionEditDialog(user);
      const adGoalTrigger = within(dialog).getByRole('combobox', { name: '광고 목표' });
      const saveButton = within(dialog).getByRole('button', { name: '저장하기' });
      await selectCondition(user, dialog, '서비스 형태', serviceType);

      expect(within(dialog).getByRole('alert')).toHaveTextContent(message);
      expect(adGoalTrigger).toHaveTextContent('선택해 주세요');
      expect(adGoalTrigger).toHaveAccessibleDescription(message);
      expect(adGoalTrigger).toBeInvalid();
      expect(saveButton).toBeDisabled();
      await user.click(saveButton);
      expectNoTagSaveRequested();

      await selectCondition(user, dialog, '광고 목표', '클릭·트래픽 유입');
      expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
      expect(adGoalTrigger).toHaveTextContent('클릭·트래픽 유입');
      await user.click(saveButton);

      await waitFor(() => expectTagSaveRequested('"campaignObjective":"TRAFFIC"'));
    },
  );

  it('restores the app-only ad goal when the service type returns to an app', async () => {
    const user = userEvent.setup();
    onboardingTagQueryMock.mockReturnValue({
      data: {
        ...ACTIVE_ONBOARDING_TAG,
        serviceType: 'MOBILE_APP',
        campaignObjective: 'APP_INSTALL',
      },
    });
    renderMyPage(true);

    const dialog = await openAdsConditionEditDialog(user);
    await selectCondition(user, dialog, '서비스 형태', '웹 서비스');
    expect(within(dialog).getByRole('alert')).toBeVisible();
    await selectCondition(user, dialog, '서비스 형태', '앱 + 웹 모두');

    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
    expect(within(dialog).getByRole('combobox', { name: '광고 목표' })).toHaveTextContent(
      '앱 설치',
    );
    expect(within(dialog).getByRole('button', { name: '저장하기' })).toBeEnabled();
  });

  it('keeps a common ad goal when the service type changes from app to web', async () => {
    const user = userEvent.setup();
    onboardingTagQueryMock.mockReturnValue({
      data: { ...ACTIVE_ONBOARDING_TAG, serviceType: 'MOBILE_APP', campaignObjective: 'TRAFFIC' },
    });
    renderMyPage(true);

    const dialog = await openAdsConditionEditDialog(user);
    await selectCondition(user, dialog, '서비스 형태', '웹 서비스');

    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
    expect(within(dialog).getByRole('combobox', { name: '광고 목표' })).toHaveTextContent(
      '클릭·트래픽 유입',
    );
    expect(within(dialog).getByRole('button', { name: '저장하기' })).toBeEnabled();
  });

  it('opens the web ad goal dropdown with the Figma options', async () => {
    const user = userEvent.setup();
    renderMyPage(true, {
      adsCondition: {
        tags: ['쇼핑·커머스', '#웹 서비스', '30대, 40대', '구매 전환', '50만 원', '1개월'],
      },
    });

    await user.click(screen.getByRole('button', { name: '수정하기' }));
    const dialog = await screen.findByRole('dialog', { name: '내 광고 조건' });

    await user.click(within(dialog).getByRole('combobox', { name: '광고 목표' }));
    expect(await screen.findAllByRole('option')).toHaveLength(5);
    expect(await screen.findByRole('option', { name: '구매·결제 전환' })).toBeVisible();
    expect(screen.queryByRole('option', { name: '앱 설치' })).not.toBeInTheDocument();
  });

  it('opens the app ad goal dropdown with the Figma options', async () => {
    const user = userEvent.setup();
    renderMyPage(true, {
      adsCondition: {
        tags: ['쇼핑·커머스', '#모바일 앱', '30대, 40대', '앱 설치', '50만 원', '1개월'],
      },
    });

    await user.click(screen.getByRole('button', { name: '수정하기' }));
    const dialog = await screen.findByRole('dialog', { name: '내 광고 조건' });

    await user.click(within(dialog).getByRole('combobox', { name: '광고 목표' }));
    expect(await screen.findAllByRole('option')).toHaveLength(7);
    expect(await screen.findByRole('option', { name: '앱 설치' })).toBeVisible();
    expect(await screen.findByRole('option', { name: '인앱 구매·행동' })).toBeVisible();
  });

  it('opens the campaign period dropdown with the Figma options', async () => {
    const user = userEvent.setup();
    renderMyPage(true, {
      adsCondition: {
        tags: ['쇼핑·커머스', '#웹 서비스', '30대, 40대', '구매 전환', '50만 원', '1개월'],
      },
    });

    await user.click(screen.getByRole('button', { name: '수정하기' }));
    const dialog = await screen.findByRole('dialog', { name: '내 광고 조건' });

    await user.click(within(dialog).getByRole('combobox', { name: '집행 기간' }));
    expect(await screen.findAllByRole('option')).toHaveLength(5);
    expect(await screen.findByRole('option', { name: '2~3주' })).toBeVisible();
    expect(await screen.findByRole('option', { name: '1개월' })).toBeVisible();
    expect(screen.queryByRole('option', { name: '2~3주 (8~21일)' })).not.toBeInTheDocument();
  });

  it('renders the full skeleton while the mypage data is pending', () => {
    renderMyPage(true, { isLoading: true });

    expect(screen.getByRole('status', { name: '마이페이지를 불러오고 있어요' })).toBeVisible();
    expect(screen.getByTestId('my-profile-skeleton')).toBeVisible();
    expect(screen.getByRole('heading', { name: '내 광고 조건' })).toBeVisible();
    expect(screen.getByRole('heading', { name: '저장된 결과' })).toBeVisible();
    expect(screen.getByText('로그아웃')).toBeVisible();
    expect(screen.queryByText('YAPP')).not.toBeInTheDocument();
  });

  it('renders the profile skeleton while the profile request is pending', () => {
    fetchMock.mockReturnValueOnce(new Promise<Response>(() => {}));

    renderMyPage(true);

    expect(screen.getByRole('status', { name: '내 정보를 불러오고 있어요' })).toBeVisible();
    expect(screen.getByTestId('my-profile-skeleton')).toBeVisible();
    expect(screen.queryByText('YAPP')).not.toBeInTheDocument();
  });

  it('renders the ad condition skeleton while the onboarding tag request is pending', () => {
    onboardingTagQueryMock.mockReturnValue({ data: undefined, isPending: true });

    renderMyPage(true);

    expect(screen.getByTestId('my-ads-condition-skeleton')).toBeVisible();
    expect(screen.getByRole('heading', { name: '내 광고 조건' })).toBeVisible();
    expect(screen.getByText('온보딩에서 입력한 조건이에요')).toBeVisible();
    expect(screen.queryByText('#쇼핑·커머스')).not.toBeInTheDocument();
  });

  it('renders saved result skeletons while the recommendation request is pending', () => {
    renderMyPage(true, { savedRecommendationsLoading: true });

    expect(screen.getByTestId('recommendation-results-skeleton')).toBeVisible();
    expect(screen.getByRole('status', { name: '저장된 결과를 불러오고 있어요' })).toBeVisible();
    expect(screen.queryByText('저장된 결과를 불러오는 중이에요')).not.toBeInTheDocument();
  });

  it('refreshes the page when the profile request returns unauthorized', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }));

    const { queryClient } = renderMyPage(true);

    await waitFor(() => {
      expect(queryClient.getQueryData(authSessionQueryKey)).toEqual({ authenticated: false });
    });
    expect(refreshMock).toHaveBeenCalledOnce();
  });

  it('opens and closes the logout confirmation modal', async () => {
    const user = userEvent.setup();
    renderMyPage(true);

    await user.click(await screen.findByRole('button', { name: '로그아웃' }));

    const dialog = await screen.findByRole('dialog', { name: '정말 로그아웃하시겠어요?' });
    expect(dialog).toBeVisible();
    expect(dialog).toHaveTextContent('언제든 다시 로그인해서 저장된 결과를');

    await user.click(within(dialog).getByRole('button', { name: '취소' }));
    expect(
      screen.queryByRole('dialog', { name: '정말 로그아웃하시겠어요?' }),
    ).not.toBeInTheDocument();
  });

  it('handles logout success in the page UI', async () => {
    const user = userEvent.setup();
    renderMyPage(true);

    await user.click(await screen.findByRole('button', { name: '로그아웃' }));
    const dialog = await screen.findByRole('dialog', { name: '정말 로그아웃하시겠어요?' });
    await user.click(within(dialog).getByRole('button', { name: '로그아웃' }));

    expect(logoutMock).toHaveBeenCalledOnce();

    act(() => {
      logoutMock.mock.calls[0]?.[0]?.onSuccess?.();
    });

    expect(showToastMock).toHaveBeenCalledWith({
      id: 'logout-success',
      description: '로그아웃했어요',
      type: 'success',
    });
    expect(replaceMock).toHaveBeenCalledWith('/');
    expect(refreshMock).toHaveBeenCalledOnce();
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: '정말 로그아웃하시겠어요?' }),
      ).not.toBeInTheDocument();
    });
  });

  it('opens the withdrawal confirmation modal', async () => {
    const user = userEvent.setup();
    renderMyPage(true);

    await user.click(await screen.findByRole('button', { name: '탈퇴하기' }));

    const dialog = await screen.findByRole('dialog', { name: '채소집을 정말 떠나시겠어요?' });
    expect(dialog).toBeVisible();
    expect(within(dialog).getByRole('button', { name: '돌아가기' })).toBeVisible();
    expect(within(dialog).getByRole('button', { name: '탈퇴하기' })).toBeVisible();
    expect(within(dialog).getByAltText('')).toHaveAttribute(
      'src',
      '/mypage-assets/withdraw-illustration.svg',
    );

    await user.click(within(dialog).getByRole('button', { name: '탈퇴하기' }));
    expect(withdrawMock).toHaveBeenCalledOnce();
    expect(screen.getByRole('dialog', { name: '채소집을 정말 떠나시겠어요?' })).toBeVisible();
  });

  it('shows a failure toast when withdrawal fails', async () => {
    const user = userEvent.setup();
    renderMyPage(true);

    await user.click(await screen.findByRole('button', { name: '탈퇴하기' }));
    withdrawOptions.at(-1)?.onError?.();

    expect(showToastMock).toHaveBeenCalledWith({
      id: 'withdraw-error',
      description: '탈퇴하지 못했어요. 다시 시도해 주세요.',
      type: 'warning',
    });
  });
});
