'use client';

import type { RefCallback } from 'react';
import { useVisibilityObserver } from './use-visibility-observer';

/** 화면에 표시 가능한 면적의 절반 이상이 500ms 유지되면 기록한다. key가 null이면 관찰을 중단한다. */
export function useVisibleContent(
  onVisible: () => void,
  key: string | number | null,
): RefCallback<Element> {
  return useVisibilityObserver({ basis: 'viewport', onVisible, viewKey: key });
}
