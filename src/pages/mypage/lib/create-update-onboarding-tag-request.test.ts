import { describe, expect, it } from 'vitest';

import { CATEGORY_OPTION_LIST } from '@/features/ad-onboarding/model/common-onboarding-options';
import {
  DEFAULT_MY_ADS_CONDITION_EDIT_VALUES,
  type MyAdsConditionEditValues,
} from '@/pages/mypage/model/my-ads-condition-edit';
import type { UpdateOnboardingTagRequest } from '@/shared/api/generated/types.gen';
import { getRecommendationCategoryLabel } from '@/shared/lib/recommendation-labels';

import { createUpdateOnboardingTagRequest } from './create-update-onboarding-tag-request';

/** API 업종 enum 전체. 누락되거나 잘못된 값은 타입 검사에서 드러난다. */
const API_INDUSTRY_LABELS = {
  GAME: '게임',
  ENTERTAINMENT: '엔터테인먼트',
  EDUCATION: '교육',
  SOCIAL_COMMUNITY: '소셜·커뮤니티',
  LIFESTYLE: '라이프 스타일',
  HEALTH_FITNESS: '건강·피트니스',
  FOOD_BEVERAGE: '음식·음료',
  SHOPPING_COMMERCE: '쇼핑·커머스',
  FINANCE_FINTECH: '금융·핀테크',
  BUSINESS_B2B: '비즈니스·B2B',
  MEDICAL_HEALTHCARE: '의료·헬스케어',
  TRAVEL_ACCOMMODATION: '여행·숙박',
  MUSIC_MEDIA: '음악·미디어',
  PRODUCTIVITY_UTILITY: '생산성·유틸리티',
  SPORTS: '스포츠',
  NEWS_INFORMATION: '뉴스·정보',
  OTHERS: '기타',
} as const satisfies Record<UpdateOnboardingTagRequest['industry'], string>;

describe('createUpdateOnboardingTagRequest', () => {
  it('maps the edit form values to the onboarding tag API request', () => {
    const values: MyAdsConditionEditValues = {
      category: '쇼핑·커머스',
      serviceType: '웹 서비스',
      ageRange: '30대, 40대',
      adGoal: '구매 전환',
      minBudget: '50',
      maxBudget: '500',
      campaignPeriod: '1개월',
    };

    expect(createUpdateOnboardingTagRequest(values)).toEqual({
      industry: 'SHOPPING_COMMERCE',
      serviceType: 'WEB',
      targetAgeBands: ['AGE_30S', 'AGE_40S'],
      campaignObjective: 'CONVERSION',
      budgetMin: 500_000,
      budgetMax: 5_000_000,
      period: 'M1',
    });
  });

  it('maps app-only options and the other category', () => {
    const values: MyAdsConditionEditValues = {
      category: '기타',
      serviceType: '모바일 앱',
      ageRange: '50대 이상',
      adGoal: '앱 설치',
      minBudget: '0',
      maxBudget: '100',
      campaignPeriod: '3개월 이상',
    };

    expect(createUpdateOnboardingTagRequest(values)).toEqual({
      industry: 'OTHERS',
      serviceType: 'MOBILE_APP',
      targetAgeBands: ['AGE_50S_PLUS'],
      campaignObjective: 'APP_INSTALL',
      budgetMin: 0,
      budgetMax: 1_000_000,
      period: 'GE_3M',
    });
  });

  it('covers every onboarding category with an API industry', () => {
    expect(CATEGORY_OPTION_LIST.map((option) => option.label)).toEqual(
      Object.values(API_INDUSTRY_LABELS),
    );
  });

  it.each(Object.entries(API_INDUSTRY_LABELS))(
    'maps the category to %s and displays its tag as %s',
    (industry, label) => {
      const request = createUpdateOnboardingTagRequest({
        ...DEFAULT_MY_ADS_CONDITION_EDIT_VALUES,
        category: label,
      });

      expect(request.industry).toBe(industry);
      expect(getRecommendationCategoryLabel(industry)).toBe(label);
    },
  );
});
