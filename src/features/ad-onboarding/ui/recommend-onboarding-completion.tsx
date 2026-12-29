'use client';

/** 추천을 요청한 후의 완료 헤더, 검색 중 안내와 오류 복구 동작. */
import type { JSX, Ref } from 'react';
import { RotateCcw } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import {
  RECOMMEND_ONBOARDING_PROGRESS_LABEL_LIST,
  RECOMMEND_ONBOARDING_TOTAL_STEP_COUNT,
} from '@/features/ad-onboarding/model/onboarding-step';
import { useRecommendOnboardingStore } from '@/features/ad-onboarding/model/recommend-onboarding-store';
import { Button } from '@/shared/ui/button';
import { Box } from '@/shared/ui/layout/box';
import { Stack } from '@/shared/ui/layout/stack';
import { VStack } from '@/shared/ui/layout/v-stack';
import { GraphicModal, Modal } from '@/shared/ui/modal';
import { StepBar } from '@/shared/ui/step-bar';
import { Text } from '@/shared/ui/text';

type CompletionProps = { ref?: Ref<HTMLDivElement> } & (
  | { status: 'loading' | 'empty' }
  | { status: 'error'; onRestart?: () => void }
);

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

function FolderGraphic({ surface }: { surface: 'page' | 'modal' }): JSX.Element {
  return (
    <Image
      src={
        surface === 'page'
          ? '/simulator-assets/recommendation-empty-state.png'
          : '/recommend-assets/no-channels.png'
      }
      loading="eager"
      unoptimized
      alt=""
      width={235}
      height={191}
      className="shrink-0"
    />
  );
}

function RecommendationErrorModal({ onRestart }: { onRestart?: () => void }): JSX.Element {
  const router = useRouter();
  const resetAnswer = useRecommendOnboardingStore((state) => state.resetAnswer);

  function leave(destination: '/' | '/recommend') {
    resetAnswer();
    if (destination === '/recommend' && onRestart) {
      onRestart();
      return;
    }
    router.replace(destination);
  }

  return (
    <Modal.Root open>
      <GraphicModal
        className="px-030 pb-024 pt-040 max-h-[calc(100dvh-32px)] items-center overflow-y-auto"
        graphic={<FolderGraphic surface="modal" />}
        title="일시적인 오류가 발생했어요"
        description={
          <>
            요청하신 페이지를 찾을 수 없어요.
            <br />
            다시 시도해 주세요.
          </>
        }
        actions={
          <>
            <Button frame="cta" tone="secondary" size="m" onClick={() => leave('/recommend')}>
              다시 추천받기
            </Button>
            <Modal.CloseText onClick={() => leave('/')}>홈 화면으로</Modal.CloseText>
          </>
        }
      />
    </Modal.Root>
  );
}

/** 제출 및 첫 조회의 상태를 표시한다. 제출 페이지에서 재시작하면 기존 폼도 초기화한다. */
export function RecommendOnboardingCompletion(props: CompletionProps): JSX.Element {
  const resetAnswer = useRecommendOnboardingStore((state) => state.resetAnswer);

  return (
    <Stack ref={props.ref} className="bg-surface-background-default min-h-0 flex-1">
      <CompletionHeader />
      <VStack as="main" className="px-016 pb-024 min-h-0 flex-1 overflow-y-auto">
        {props.status === 'loading' && (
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
        )}
        {props.status === 'empty' && (
          <VStack className="gap-016 pt-[clamp(32px,calc(50dvh-270px),180px)]">
            <FolderGraphic surface="page" />
            <VStack className="gap-022">
              <VStack className="gap-004 text-center">
                <Text as="h1" variant="heading-lg" className="text-text-default">
                  조건에 맞는 채널이 없어요
                </Text>
                <Text as="p" variant="body-xl" className="text-text-medium">
                  서비스 정보를 다시 입력해 주세요.
                </Text>
              </VStack>
              <Button
                frame="button"
                tone="secondary"
                size="m"
                nativeButton={false}
                leftIcon={<RotateCcw aria-hidden className="size-016" />}
                render={<Link href="/recommend" replace onClick={resetAnswer} />}
              >
                다시 입력하기
              </Button>
            </VStack>
          </VStack>
        )}
        {props.status === 'error' && <RecommendationErrorModal onRestart={props.onRestart} />}
      </VStack>
    </Stack>
  );
}
