import type { QueryClient } from '@tanstack/react-query';
import { captureAnalyticsEvent } from '@/shared/lib/analytics/capture';
import type { RecommendOnboardingDraft } from './onboarding-draft';
import { RECOMMEND_ONBOARDING_STEP_ID_LIST } from './onboarding-step';

export function stepProperties(index: number, isEdit: boolean) {
  const step = RECOMMEND_ONBOARDING_STEP_ID_LIST[index];
  if (!step) {
    throw new Error('Invalid onboarding step');
  }
  return {
    step_name: step,
    step_number: index + 1,
    total_steps: RECOMMEND_ONBOARDING_STEP_ID_LIST.length,
    is_edit: isEdit,
  };
}

export function recordStep(
  client: QueryClient,
  name: 'onboarding_step_view' | 'onboarding_step_complete' | 'onboarding_answer_update',
  index: number,
  isEdit: boolean,
) {
  captureAnalyticsEvent(client, { name, properties: stepProperties(index, isEdit) });
}

/** 입력값은 변경 여부 비교에만 사용하고 이벤트에는 포함하지 않는다. */
export function stepValue(draft: RecommendOnboardingDraft, index: number): string {
  switch (RECOMMEND_ONBOARDING_STEP_ID_LIST[index]) {
    case 'service-name':
      return JSON.stringify(draft.serviceName);
    case 'category':
      return JSON.stringify(draft.category);
    case 'service-type':
      return JSON.stringify(draft.serviceType);
    case 'age-ranges':
      return JSON.stringify([...draft.ageRangeList].sort());
    case 'ad-goal':
      return JSON.stringify(draft.adGoal);
    case 'budget':
      return JSON.stringify(draft.budget);
    case 'campaign-period':
      return JSON.stringify(draft.campaignPeriod);
    case 'ad-experience':
      return JSON.stringify([
        draft.adExperienceType,
        draft.performanceMode,
        draft.performanceFileList,
        draft.performanceManualChannelList,
      ]);
    default:
      return '';
  }
}
