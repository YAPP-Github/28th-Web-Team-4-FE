'use client';

import { useEffect, useEffectEvent, useState, type RefCallback } from 'react';

/** 콘텐츠의 보이는 면적이 화면에서 확인 가능한 면적의 절반 이상인 상태를 500ms 유지하면 기록한다. */
export function useVisibleContent(
  onVisible: () => void,
  key: string | number,
): RefCallback<Element> {
  const [target, setTarget] = useState<Element | null>(null);
  const report = useEffectEvent(onVisible);

  useEffect(() => {
    if (!target || typeof IntersectionObserver === 'undefined') {
      return;
    }
    let sent = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let observer: IntersectionObserver | undefined;

    function stop() {
      clearTimeout(timer);
      timer = undefined;
      observer?.disconnect();
      observer = undefined;
    }
    function observe() {
      stop();
      if (!target || document.visibilityState !== 'visible' || sent) {
        return;
      }
      observer = new IntersectionObserver(
        (entries, source) => {
          if (source !== observer || document.visibilityState !== 'visible') {
            return;
          }
          for (const entry of entries) {
            const bounds = entry.rootBounds;
            const visibleWidth = Math.min(
              entry.boundingClientRect.width,
              bounds?.width ?? window.innerWidth,
            );
            const visibleHeight = Math.min(
              entry.boundingClientRect.height,
              bounds?.height ?? window.innerHeight,
            );
            const isVisible =
              entry.isIntersecting &&
              visibleWidth > 0 &&
              visibleHeight > 0 &&
              entry.intersectionRect.width * entry.intersectionRect.height >=
                visibleWidth * visibleHeight * 0.5;
            if (isVisible) {
              timer ??= setTimeout(() => {
                if (!sent && document.visibilityState === 'visible') {
                  sent = true;
                  stop();
                  report();
                }
              }, 500);
            } else {
              clearTimeout(timer);
              timer = undefined;
            }
          }
        },
        { threshold: Array.from({ length: 101 }, (_, index) => index / 100) },
      );
      observer.observe(target);
    }
    observe();
    document.addEventListener('visibilitychange', observe);
    return () => {
      document.removeEventListener('visibilitychange', observe);
      stop();
    };
  }, [target, key]);
  return setTarget;
}
