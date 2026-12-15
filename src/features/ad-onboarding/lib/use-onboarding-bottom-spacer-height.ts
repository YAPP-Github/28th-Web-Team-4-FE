'use client';

import { useCallback, useEffect, useLayoutEffect, useState, type RefObject } from 'react';

import { useResizeObserver } from '@/shared/lib/use-resize-observer';

export type UseOnboardingBottomSpacerHeightOptions = {
  scrollContainerRef: RefObject<HTMLElement | null>;
  activeStepRef: RefObject<HTMLDivElement | null>;
  latestAnswerRef: RefObject<HTMLDivElement | null>;
  contentEndRef: RefObject<HTMLDivElement | null>;
  paddingBlock: number;
  keyboardInset: number;
};

const useClientLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function useOnboardingBottomSpacerHeight({
  scrollContainerRef,
  activeStepRef,
  latestAnswerRef,
  contentEndRef,
  paddingBlock,
  keyboardInset,
}: UseOnboardingBottomSpacerHeightOptions): number {
  const [bottomSpacerHeight, setBottomSpacerHeight] = useState(0);
  const updateBottomSpacerHeight = useCallback((): void => {
    const nextSpacerHeight = getOnboardingBottomSpacerHeight({
      scrollContainer: scrollContainerRef.current,
      activeStep: activeStepRef.current,
      latestAnswer: latestAnswerRef.current,
      contentEnd: contentEndRef.current,
      paddingBlock,
    });

    setBottomSpacerHeight((currentHeight) =>
      currentHeight === nextSpacerHeight ? currentHeight : nextSpacerHeight,
    );
  }, [activeStepRef, paddingBlock, contentEndRef, latestAnswerRef, scrollContainerRef]);

  useResizeObserver(
    [scrollContainerRef, activeStepRef, latestAnswerRef, contentEndRef],
    updateBottomSpacerHeight,
  );

  useClientLayoutEffect(() => {
    updateBottomSpacerHeight();
  });

  // 기존 질문 정렬용 여백을 재사용하고 키보드에 가리는 만큼만 확보한다.
  return Math.max(bottomSpacerHeight, keyboardInset);
}

type GetOnboardingBottomSpacerHeightOptions = {
  scrollContainer: HTMLElement | null;
  activeStep: HTMLDivElement | null;
  latestAnswer: HTMLDivElement | null;
  contentEnd: HTMLDivElement | null;
  paddingBlock: number;
};

function getOnboardingBottomSpacerHeight({
  scrollContainer,
  activeStep,
  latestAnswer,
  contentEnd,
  paddingBlock,
}: GetOnboardingBottomSpacerHeightOptions): number {
  if (!scrollContainer || !activeStep) {
    return 0;
  }

  const targetElement = latestAnswer ?? activeStep;
  const endElement = contentEnd ?? activeStep;
  const targetRect = targetElement.getBoundingClientRect();
  const endRect = endElement.getBoundingClientRect();
  const visibleContentHeight = Math.max(0, endRect.bottom - targetRect.top);

  return Math.ceil(
    Math.max(0, scrollContainer.clientHeight - visibleContentHeight - 2 * paddingBlock),
  );
}
