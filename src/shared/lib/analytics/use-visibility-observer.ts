'use client';

import { useEffect, useEffectEvent, useRef, useState, type RefCallback } from 'react';
import type { AnalyticsEventKey, AnalyticsScopeProperties } from './events';

type VisibilityOptions = {
  basis: 'target' | 'viewport';
  onVisible: () => void;
  viewKey?: string | number | null;
  screen?: AnalyticsScopeProperties['screen'];
  event?: AnalyticsEventKey;
};

const MIN_RATIO = 0.5;
const EXPOSURE_MS = 500;

function requiredArea(entry: IntersectionObserverEntry, basis: VisibilityOptions['basis']) {
  const { width, height } = entry.boundingClientRect;
  if (basis === 'target') {
    return width * height * MIN_RATIO;
  }
  return (
    Math.min(width, entry.rootBounds?.width ?? window.innerWidth) *
    Math.min(height, entry.rootBounds?.height ?? window.innerHeight) *
    MIN_RATIO
  );
}

/** 화면과 콘텐츠가 같으면 DOM이 바뀌어도 이미 기록한 노출을 반복하지 않는다. */
export function useVisibilityObserver({
  basis,
  onVisible,
  viewKey,
  screen,
  event,
}: VisibilityOptions): RefCallback<Element> {
  const [target, setTarget] = useState<Element | null>(null);
  const sent = useRef(false);
  const report = useEffectEvent(onVisible);

  useEffect(() => {
    sent.current = false;
  }, [screen, event, viewKey]);

  useEffect(() => {
    if (
      viewKey === null ||
      !target ||
      sent.current ||
      typeof IntersectionObserver === 'undefined'
    ) {
      return;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    let observer: IntersectionObserver | undefined;
    let threshold = MIN_RATIO;

    function cancelTimer() {
      clearTimeout(timer);
      timer = undefined;
    }

    function observe() {
      observer?.disconnect();
      observer = undefined;
      if (!target || sent.current || document.visibilityState !== 'visible') {
        cancelTimer();
        return;
      }
      observer = new IntersectionObserver(onIntersection, { threshold });
      observer.observe(target);
    }

    function onIntersection(entries: IntersectionObserverEntry[], source: IntersectionObserver) {
      if (source !== observer || document.visibilityState !== 'visible') {
        return;
      }
      let nextThreshold = threshold;
      for (const entry of entries) {
        const minimum = requiredArea(entry, basis);
        const { width, height } = entry.boundingClientRect;
        const visible = entry.intersectionRect.width * entry.intersectionRect.height;
        if (basis === 'viewport' && minimum > 0) {
          // Observer의 분모는 항상 대상 전체다. 화면 세 배 높이의 패널은 1/6에서 통지받는다.
          nextThreshold = minimum / (width * height);
        }
        if (!entry.isIntersecting || minimum <= 0 || visible < minimum) {
          cancelTimer();
          continue;
        }
        timer ??= setTimeout(() => {
          if (document.visibilityState === 'visible' && !sent.current) {
            sent.current = true;
            stop();
            report();
          }
        }, EXPOSURE_MS);
      }
      if (threshold !== nextThreshold) {
        threshold = nextThreshold;
        observe();
      }
    }

    function refreshSize() {
      // 크기만 바뀌어 기존 임계값을 통과하지 않은 경우에도 새 교차 영역을 받는다.
      if (observer) {
        observe();
      }
    }

    const resize =
      typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(refreshSize);
    function stop() {
      cancelTimer();
      observer?.disconnect();
      observer = undefined;
      resize?.disconnect();
      document.removeEventListener('visibilitychange', observe);
      window.removeEventListener('resize', refreshSize);
    }

    document.addEventListener('visibilitychange', observe);
    resize?.observe(target);
    if (basis === 'viewport') {
      window.addEventListener('resize', refreshSize);
    }
    observe();
    return stop;
  }, [target, basis, screen, event, viewKey]);

  return setTarget;
}
