'use client';

/** iOS 키보드의 표시 영역과 온보딩 내부 스크롤을 동기화한다. */

import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';

const SCROLL_MARGIN = 12;

type VisibleBounds = { top: number; bottom: number; inset: number };

function getVisibleBounds(container: HTMLElement, viewport: VisualViewport): VisibleBounds {
  const rect = container.getBoundingClientRect();
  // iOS에서 문서 자체가 이동한 만큼은 getBoundingClientRect에 이미 반영된다.
  const viewportTop = viewport.pageTop - window.scrollY;
  const top = Math.max(rect.top, viewportTop);
  const bottom = Math.min(rect.bottom, viewportTop + viewport.height);

  return { top, bottom, inset: Math.max(0, Math.ceil(rect.bottom - bottom)) };
}

function revealQuestion(
  container: HTMLElement,
  { top, bottom }: VisibleBounds,
  step: HTMLElement,
  input: HTMLInputElement,
): void {
  const question = step.getBoundingClientRect();
  const available = bottom - top;
  if (available <= 0) {
    return;
  }

  // 말풍선의 상하 패딩을 일부 잘라도 질문이 들어가지 않으면 입력칸을 우선한다.
  const fits = question.height <= available + SCROLL_MARGIN * 2;
  const target = fits ? question : input.getBoundingClientRect();
  const margin = Math.min(SCROLL_MARGIN, (available - target.height) / 2);
  // 긴 성과 입력 폼도 입력칸과 하단 액션이 함께 들어가면 버튼까지 노출한다.
  const targetBottom =
    question.bottom - target.top <= available - margin * 2 ? question.bottom : target.bottom;
  const delta =
    Math.min(0, target.top - top - margin) + Math.max(0, targetBottom - bottom + margin);
  if (Math.abs(delta) >= 1) {
    container.scrollTop += delta;
  }
}

/** iOS 키보드가 가린 높이를 반환하고, 하단 여백이 반영된 뒤 현재 질문을 노출한다. */
export function useOnboardingVisualViewport(
  containerRef: RefObject<HTMLElement | null>,
  activeStepRef: RefObject<HTMLElement | null>,
): number {
  const [bounds, setBounds] = useState<VisibleBounds | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const viewport = window.visualViewport;
    if (!container || !viewport || !window.CSS?.supports?.('-webkit-touch-callout', 'none')) {
      return;
    }

    let manuallyScrolled = false;
    let frame: number | undefined;
    const measure = () => {
      frame = undefined;
      const input = document.activeElement;
      if (
        !(input instanceof HTMLInputElement) ||
        input.readOnly ||
        !['text', 'number', 'search'].includes(input.type) ||
        viewport.scale !== 1 ||
        viewport.height >= document.documentElement.clientHeight ||
        !activeStepRef.current?.contains(input)
      ) {
        setBounds(null);
      } else if (!manuallyScrolled) {
        setBounds(getVisibleBounds(container, viewport));
      }
    };

    // 채널 추가 직후에는 새 입력칸과 질문의 배치가 끝난 프레임에서 측정한다.
    const update = () => {
      frame ??= requestAnimationFrame(measure);
    };
    const onFocus = () => {
      manuallyScrolled = false;
      update();
    };
    const onManualScroll = () => {
      manuallyScrolled = true;
    };

    const controller = new AbortController();
    const { signal } = controller;
    container.addEventListener('focusin', onFocus, { signal });
    container.addEventListener('focusout', update, { signal });
    container.addEventListener('touchmove', onManualScroll, { passive: true, signal });
    container.addEventListener('wheel', onManualScroll, { passive: true, signal });
    viewport.addEventListener('resize', update, { signal });
    viewport.addEventListener('scroll', update, { signal });
    return () => {
      controller.abort();
      if (frame !== undefined) {
        cancelAnimationFrame(frame);
      }
    };
  }, [activeStepRef, containerRef]);

  useLayoutEffect(() => {
    const input = document.activeElement;
    const step = activeStepRef.current;
    const container = containerRef.current;
    if (bounds && container && step && input instanceof HTMLInputElement && step.contains(input)) {
      revealQuestion(container, bounds, step, input);
    }
  }, [bounds, activeStepRef, containerRef]);

  return bounds?.inset ?? 0;
}
