import { BUDGET_STEP_LIST, formatBudgetRange } from '@/features/ad-onboarding/lib/budget-snap';
import type {
  MyOnboardingTagResponse,
  PageResponseChannelComparisonSummaryResponse,
  PageResponseSimulationSummaryResponse,
} from '@/shared/api/generated/types.gen';

import {
  createMyAdsCondition,
  createSavedChannelComparisons,
  createSavedRecommendations,
  createSavedSimulations,
} from './my-page-content';

const BASE_ONBOARDING_TAG: MyOnboardingTagResponse = {
  hasOnboarding: true,
  onboardingId: 'onboarding-1',
  serviceName: '채소집',
  industry: 'SHOPPING_COMMERCE',
  serviceType: 'WEB',
  targetAgeBands: ['AGE_30S', 'AGE_40S'],
  campaignObjective: 'CONVERSION',
  budgetMin: 500_000,
  budgetMax: 5_000_000,
  period: 'M1',
  adExperience: 'EXPERIENCED',
};

/** 온보딩에서 고를 수 있는 모든 최소·최대 예산 조합. */
const ONBOARDING_BUDGET_RANGES = BUDGET_STEP_LIST.flatMap(({ amount: minAmount }) =>
  BUDGET_STEP_LIST.filter(({ amount }) => amount >= minAmount).map(({ amount: maxAmount }) => ({
    minAmount,
    maxAmount,
  })),
);

describe('createMyAdsCondition', () => {
  it('returns no condition when the user has no onboarding', () => {
    expect(createMyAdsCondition({ ...BASE_ONBOARDING_TAG, hasOnboarding: false })).toBeUndefined();
  });

  it('maps API onboarding values to the condition card labels', () => {
    expect(createMyAdsCondition(BASE_ONBOARDING_TAG)).toEqual({
      tags: ['쇼핑·커머스', '웹 서비스', '30대, 40대', '구매 전환', '50만 원~500만 원', '1개월'],
    });
  });

  it('uses the undecided label when the API returns UNDECIDED', () => {
    expect(
      createMyAdsCondition({
        ...BASE_ONBOARDING_TAG,
        targetAgeBands: ['UNDECIDED'],
      })?.tags[2],
    ).toBe('잘 모르겠어요');
  });

  it('lists consecutive age bands separately in age order', () => {
    expect(
      createMyAdsCondition({
        ...BASE_ONBOARDING_TAG,
        targetAgeBands: ['AGE_40S', 'AGE_20S', 'AGE_30S'],
      })?.tags[2],
    ).toBe('20대, 30대, 40대');
  });

  it.each([
    { label: '최소 0원', budgetMin: 0, budgetMax: 2_000_000, expected: '0원~200만 원' },
    { label: '최소·최대 동일', budgetMin: 500_000, budgetMax: 500_000, expected: '50만 원' },
    { label: '모두 0원', budgetMin: 0, budgetMax: 0, expected: '0원' },
    { label: '최소 없음', budgetMin: null, budgetMax: 2_000_000, expected: '200만 원' },
    { label: '최대 없음', budgetMin: 0, budgetMax: null, expected: '예산 미정' },
    {
      label: '만원 단위가 아닌 금액',
      budgetMin: 15_000,
      budgetMax: 10_000_000,
      expected: '15,000원~1,000만 원',
    },
  ])('formats the budget tag: $label', ({ budgetMin, budgetMax, expected }) => {
    expect(createMyAdsCondition({ ...BASE_ONBOARDING_TAG, budgetMin, budgetMax })?.tags[4]).toBe(
      expected,
    );
  });

  it.each(ONBOARDING_BUDGET_RANGES)(
    'formats the budget step range $minAmount~$maxAmount the same way as onboarding',
    (range) => {
      expect(
        createMyAdsCondition({
          ...BASE_ONBOARDING_TAG,
          budgetMin: range.minAmount,
          budgetMax: range.maxAmount,
        })?.tags[4],
      ).toBe(formatBudgetRange(range));
    },
  );
});

describe('createSavedRecommendations', () => {
  it('maps saved recommendation summaries to the mypage card model', () => {
    expect(
      createSavedRecommendations([
        {
          id: 'recommendation-1',
          serviceName: '채소집',
          createdAt: '2026-06-11T15:00:00Z',
          channelNames: ['네이버 검색광고', '메타 광고'],
        },
      ]),
    ).toEqual([
      {
        id: 'recommendation-1',
        title: '채소집',
        lastRecommendedAt: '2026.06.12',
        channelNames: ['네이버 검색광고', '메타 광고'],
      },
    ]);
  });

  it('uses a fallback title when the saved service name is null', () => {
    expect(
      createSavedRecommendations([
        {
          id: 'recommendation-2',
          serviceName: null,
          createdAt: 'invalid-date',
          channelNames: [],
        },
      ])[0],
    ).toMatchObject({
      title: '이름 없는 서비스',
      lastRecommendedAt: 'invalid-date',
    });
  });
});

describe('saved result mappers', () => {
  it('maps saved channel comparisons to the MyPage card model', () => {
    const response: PageResponseChannelComparisonSummaryResponse = {
      content: [
        {
          id: 'comparison-1',
          serviceName: '채소집',
          createdAt: '2026-08-18T10:30:00Z',
          channelNames: ['네이버 검색광고', '메타 광고'],
        },
      ],
      number: 0,
      size: 3,
      totalElements: 1,
      totalPages: 1,
      first: true,
      last: true,
    };

    expect(createSavedChannelComparisons(response)).toEqual([
      {
        id: 'comparison-1',
        title: '채소집',
        savedAt: '2026년 8월 18일',
        channelNames: ['네이버 검색광고', '메타 광고'],
      },
    ]);
  });

  it('uses a fallback title when a saved simulation has no service name', () => {
    const response: PageResponseSimulationSummaryResponse = {
      content: [
        {
          id: 'simulation-1',
          serviceName: null,
          createdAt: '2026-08-17T10:30:00Z',
          channelNames: ['네이버 검색광고'],
        },
      ],
      number: 0,
      size: 3,
      totalElements: 1,
      totalPages: 1,
      first: true,
      last: true,
    };

    expect(createSavedSimulations(response)).toEqual([
      {
        id: 'simulation-1',
        title: '예산 시뮬레이션',
        savedAt: '2026년 8월 17일',
        channelNames: ['네이버 검색광고'],
      },
    ]);
  });
});
