'use client';

/** 추천을 요청한 후의 완료 헤더, 검색 중 안내와 오류 복구 동작. */
import type { JSX } from 'react';
import Image from 'next/image';

import {
  RECOMMEND_ONBOARDING_PROGRESS_LABEL_LIST,
  RECOMMEND_ONBOARDING_TOTAL_STEP_COUNT,
} from '@/features/ad-onboarding/model/onboarding-step';
import { Box } from '@/shared/ui/layout/box';
import { Stack } from '@/shared/ui/layout/stack';
import { VStack } from '@/shared/ui/layout/v-stack';
import { StepBar } from '@/shared/ui/step-bar';
import { Text } from '@/shared/ui/text';

function CompletionHeader(): JSX.Element {
  return (
    <Box className="bg-surface-lowest border-outline-low px-016 sm:px-032 w-full shrink-0 border-b lg:px-120">
      <Stack className="gap-006 py-018 mx-auto w-full max-w-[792px]">
        <Text variant="heading-lg" className="text-text-highest">
          입력 완료!
        </Text>
        <StepBar
          currentStep={RECOMMEND_ONBOARDING_TOTAL_STEP_COUNT}
          totalSteps={RECOMMEND_ONBOARDING_TOTAL_STEP_COUNT}
          labels={RECOMMEND_ONBOARDING_PROGRESS_LABEL_LIST}
          ariaLabel="광고 채널 추천 진행률"
        />
      </Stack>
    </Box>
  );
}

export function RecommendOnboardingCompletion(): JSX.Element {
  return (
    <Stack className="bg-surface-background-default min-h-0 flex-1">
      <CompletionHeader />
      <VStack as="main" className="px-016 pb-024 min-h-0 flex-1 overflow-y-auto">
        <VStack
          role="status"
          aria-busy="true"
          className="gap-020 pt-[clamp(32px,calc(50dvh-250px),200px)]"
        >
          <Box className="relative h-[191px] w-[235px]">
            <Image
              src="/recommend-assets/finding-channels.svg"
              alt=""
              width={166}
              height={165}
              loading="eager"
              className="left-036 top-016 absolute"
            />
          </Box>
          <VStack className="gap-004 text-center">
            <Text as="h1" variant="heading-lg" className="text-text-default">
              나에게 딱 맞는 채널을 찾는 중...
            </Text>
            <Text as="p" variant="body-xl" className="text-text-medium">
              잠시만 기다려 주세요
            </Text>
          </VStack>
        </VStack>
      </VStack>
    </Stack>
  );
}
