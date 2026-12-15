'use client';

import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { useReducedMotion } from 'motion/react';

import { useOnboardingBottomSpacerHeight } from './use-onboarding-bottom-spacer-height';
import { useOnboardingVisualViewport } from './use-onboarding-visual-viewport';

export type RecommendOnboardingScroll = {
  activeStepRef: RefObject<HTMLDivElement | null>;
  latestAnswerRef: RefObject<HTMLDivElement | null>;
  contentEndRef: RefObject<HTMLDivElement | null>;
  bottomSpacerHeight: number;
  scrollToActiveStep: () => void;
  scrollToLatestAnswer: () => void;
};

const ONBOARDING_PADDING_BLOCK = 24;

export function useRecommendOnboardingScroll(
  scrollContainerRef: RefObject<HTMLElement | null>,
): RecommendOnboardingScroll {
  const activeStepRef = useRef<HTMLDivElement>(null);
  const latestAnswerRef = useRef<HTMLDivElement>(null);
  const contentEndRef = useRef<HTMLDivElement>(null);
  const scrollFrameRef = useRef<number | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const keyboardInset = useOnboardingVisualViewport(scrollContainerRef, activeStepRef);
  const bottomSpacerHeight = useOnboardingBottomSpacerHeight({
    scrollContainerRef,
    activeStepRef,
    latestAnswerRef,
    contentEndRef,
    paddingBlock: ONBOARDING_PADDING_BLOCK,
    keyboardInset,
  });

  const scheduleScrollToElement = useCallback(
    (elementRef: RefObject<HTMLDivElement | null>): void => {
      if (scrollFrameRef.current !== null) {
        cancelAnimationFrame(scrollFrameRef.current);
      }

      scrollFrameRef.current = requestAnimationFrame(() => {
        scrollFrameRef.current = null;

        const element = elementRef.current;
        const scrollContainer = scrollContainerRef.current;

        if (!element || !scrollContainer) {
          return;
        }

        const containerRect = scrollContainer.getBoundingClientRect();
        const elementRect = element.getBoundingClientRect();
        const scrollMarginTop = Number.parseFloat(getComputedStyle(element).scrollMarginTop) || 0;
        const top = Math.max(
          0,
          scrollContainer.scrollTop + elementRect.top - containerRect.top - scrollMarginTop,
        );

        scrollContainer.scrollTo({
          top,
          behavior: shouldReduceMotion === true ? 'auto' : 'smooth',
        });
      });
    },
    [scrollContainerRef, shouldReduceMotion],
  );

  const scrollToActiveStep = useCallback(() => {
    scheduleScrollToElement(activeStepRef);
  }, [scheduleScrollToElement]);

  const scrollToLatestAnswer = useCallback(() => {
    scheduleScrollToElement(latestAnswerRef);
  }, [scheduleScrollToElement]);

  useEffect(
    () => () => {
      if (scrollFrameRef.current !== null) {
        cancelAnimationFrame(scrollFrameRef.current);
      }
    },
    [],
  );

  return {
    activeStepRef,
    latestAnswerRef,
    contentEndRef,
    bottomSpacerHeight,
    scrollToActiveStep,
    scrollToLatestAnswer,
  };
}
