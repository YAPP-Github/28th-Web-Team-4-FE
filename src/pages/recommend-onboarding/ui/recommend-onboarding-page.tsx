'use client';

import { useRef, useState, type JSX } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';

import { RecommendOnboardingCompletion } from '@/features/ad-onboarding/ui/recommend-onboarding-completion';
import { useRecommendOnboardingStore } from '@/features/ad-onboarding';
import {
  getOnboardingFailureStage,
  submitRecommendOnboarding,
} from '@/features/ad-onboarding/api/submit-recommend-onboarding';
import { useResetScrollOnEntry } from '@/features/ad-onboarding/lib/use-reset-scroll-on-entry';
import type { RecommendOnboardingAnswer } from '@/features/ad-onboarding/model/onboarding-answer';
import {
  createRecommendOnboardingDraft,
  type RecommendOnboardingDraft,
} from '@/features/ad-onboarding/model/onboarding-draft';
import { RECOMMEND_ONBOARDING_STEP_ID_LIST } from '@/features/ad-onboarding/model/onboarding-step';
import { RecommendOnboardingFlow } from '@/features/ad-onboarding/ui/recommend-onboarding-flow';
import { getApiErrorMessage } from '@/shared/api/api-error';
import { captureAnalyticsEvent } from '@/shared/lib/analytics/capture';
import { ANALYTICS_EVENTS } from '@/shared/lib/analytics/events';
import { trackClientEvent } from '@/shared/lib/analytics/track-client';
import { Bubble } from '@/shared/ui/bubble';
import { Grid } from '@/shared/ui/layout/grid';
import { Stack } from '@/shared/ui/layout/stack';
import { Text } from '@/shared/ui/text';
import { showWarningToast } from '@/shared/ui/toast';

import { RecommendOnboardingSubHeader } from './recommend-onboarding-sub-header';

export type RecommendOnboardingPageProps = {
  initialServiceName?: string;
};

const SERVICE_NAME_PREFILLED_STEP_INDEX = RECOMMEND_ONBOARDING_STEP_ID_LIST.indexOf('category');

function getInitialStep(initialServiceName: string | undefined): number {
  return initialServiceName ? SERVICE_NAME_PREFILLED_STEP_INDEX : 0;
}

function createInitialDraft(
  initialServiceName: string | undefined,
): RecommendOnboardingDraft | undefined {
  if (!initialServiceName) {
    return undefined;
  }

  return {
    ...createRecommendOnboardingDraft(),
    serviceName: initialServiceName,
  };
}

function getAnalyticsErrorCode(
  error: unknown,
):
  | 'network_error'
  | 'timeout'
  | 'unauthorized'
  | 'forbidden'
  | 'validation_error'
  | 'rate_limited'
  | 'server_error'
  | 'unknown' {
  if (error instanceof DOMException && error.name === 'TimeoutError') {
    return 'timeout';
  }
  if (error instanceof TypeError) {
    return 'network_error';
  }
  const source = error instanceof Error && error.cause ? error.cause : error;
  if (source && typeof source === 'object' && 'response' in source) {
    const response = source.response;
    if (response instanceof Response) {
      if (response.status === 401) {
        return 'unauthorized';
      }
      if (response.status === 403) {
        return 'forbidden';
      }
      if (response.status === 429) {
        return 'rate_limited';
      }
      if (response.status >= 500) {
        return 'server_error';
      }
      if (response.status >= 400) {
        return 'validation_error';
      }
    }
  }
  return 'unknown';
}

export function RecommendOnboardingPage({
  initialServiceName: prefilledName,
}: RecommendOnboardingPageProps): JSX.Element {
  const [initialServiceName, setInitialServiceName] = useState(prefilledName);
  const scrollContainerRef = useResetScrollOnEntry();

  const router = useRouter();
  const client = useQueryClient();
  const submitting = useRef(false);
  const setAnswer = useRecommendOnboardingStore((state) => state.setAnswer);
  const initialDraft = createInitialDraft(initialServiceName);
  const [currentStep, setCurrentStep] = useState(() => getInitialStep(initialServiceName));
  const submitMutation = useMutation({
    mutationFn: submitRecommendOnboarding,
    onSettled: () => {
      submitting.current = false;
    },
    onSuccess: (result) => {
      trackClientEvent(ANALYTICS_EVENTS.recommendOnboardingCompleted, {
        service_name_prefilled: Boolean(initialServiceName),
      });
      router.push(`/recommend/onboarding/${result.onboardingId}`);
    },
    onError: (error) => {
      captureAnalyticsEvent(client, {
        name: 'onboarding_submit_fail',
        properties: {
          failure_stage: getOnboardingFailureStage(error),
          error_code: getAnalyticsErrorCode(error),
        },
      });
      if (getOnboardingFailureStage(error) === 'submit') {
        return;
      }
      showWarningToast(getApiErrorMessage(error, '온보딩 제출 중 문제가 발생했어요.'), {
        id: 'recommend-onboarding-submit-error',
      });
    },
  });

  const handleComplete = (answer: RecommendOnboardingAnswer) => {
    if (submitting.current || submitMutation.isPending) {
      return false;
    }

    submitting.current = true;
    setAnswer(answer);
    submitMutation.mutate(answer);
    return true;
  };

  if (submitMutation.isError && getOnboardingFailureStage(submitMutation.error) === 'submit') {
    return (
      <RecommendOnboardingCompletion
        status="error"
        onRestart={() => {
          if (initialServiceName) {
            router.replace('/recommend');
          }
          setInitialServiceName(undefined);
          setCurrentStep(0);
          submitMutation.reset();
        }}
      />
    );
  }

  // 파일 업로드 실패 시 선택한 파일과 답변을 그대로 복원하도록 폼을 유지한다.
  const completing = submitMutation.isPending || submitMutation.isSuccess;
  return (
    <>
      {completing && <RecommendOnboardingCompletion status="loading" />}
      <Stack hidden={completing} className="min-h-0 flex-1 overflow-clip">
        <RecommendOnboardingSubHeader currentStep={currentStep} />

        <main
          ref={scrollContainerRef}
          className="bg-surface-background-default px-016 py-024 sm:px-032 min-h-0 flex-1 overflow-y-auto overscroll-contain [overflow-anchor:none] lg:px-120"
        >
          <Grid className="mx-auto w-full max-w-[1200px] grid-cols-1 lg:grid-cols-[204px_minmax(0,792px)_1fr]">
            <Stack className="gap-024 w-full lg:col-start-2">
              <Bubble className="max-w-[282px]">
                <Text as="h1" variant="subtitle-xl" className="whitespace-pre-line">
                  {'안녕하세요!\n딱 맞는 광고 채널을 추천해 드릴게요.'}
                </Text>
              </Bubble>

              <RecommendOnboardingFlow
                initialDraft={initialDraft}
                serviceNamePrefilled={Boolean(initialServiceName)}
                scrollContainerRef={scrollContainerRef}
                currentStep={currentStep}
                onStepChange={setCurrentStep}
                onComplete={handleComplete}
              />
            </Stack>
          </Grid>
        </main>
      </Stack>
    </>
  );
}
