import { createMyAdsCondition } from '@/pages/mypage/model/my-page-content';
import type { MyOnboardingTagResponse } from '@/shared/api/generated/types.gen';

import { createMyAdsConditionEditValues } from './my-ads-condition-edit-modal';

const LEAD_ONBOARDING_TAG: MyOnboardingTagResponse = {
  hasOnboarding: true,
  onboardingId: 'onboarding-1',
  serviceName: '채소집',
  industry: 'SHOPPING_COMMERCE',
  serviceType: 'WEB',
  targetAgeBands: ['AGE_30S', 'AGE_40S'],
  // '회원가입·리드 수집'의 '원'을 예산으로 읽지 않는지 함께 확인한다.
  campaignObjective: 'LEAD',
  budgetMin: 0,
  budgetMax: 2_000_000,
  period: 'M1',
  adExperience: 'EXPERIENCED',
};

describe('createMyAdsConditionEditValues', () => {
  it.each([
    { label: '0원~200만 원', budgetMin: 0, budgetMax: 2_000_000, expected: ['0', '200'] },
    { label: '0원', budgetMin: 0, budgetMax: 0, expected: ['0', '0'] },
    { label: '50만 원', budgetMin: 500_000, budgetMax: 500_000, expected: ['50', '50'] },
    {
      label: '200만 원~1,000만 원',
      budgetMin: 2_000_000,
      budgetMax: 10_000_000,
      expected: ['200', '1000'],
    },
    {
      label: '15,000원~200만 원',
      budgetMin: 15_000,
      budgetMax: 2_000_000,
      expected: ['1.5', '200'],
    },
    { label: '예산 미정', budgetMin: null, budgetMax: null, expected: ['0', '50'] },
  ])('reads the budget back from the tag: $label', ({ label, budgetMin, budgetMax, expected }) => {
    const tags = createMyAdsCondition({ ...LEAD_ONBOARDING_TAG, budgetMin, budgetMax })?.tags ?? [];

    expect(tags).toContain(label);
    expect(createMyAdsConditionEditValues(tags)).toMatchObject({
      adGoal: '회원가입·리드 수집',
      minBudget: expected[0],
      maxBudget: expected[1],
    });
  });
});
