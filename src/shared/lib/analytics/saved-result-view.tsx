'use client';

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { captureAnalyticsEvent } from './capture';
import type { AnalyticsEventProperties } from './events';

type ResultType = AnalyticsEventProperties<'saved_result_view'>['result_type'];

/** 로딩과 오류가 아닌 화면이 렌더링된 뒤 결과별 최초 한 번 기록한다. ID는 전송하지 않는다. */
export function useSavedResultView(
  resultId: string,
  resultType: ResultType,
  channelCount: number | undefined,
  enabled: boolean,
) {
  const client = useQueryClient();
  const sentId = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled || channelCount === undefined || sentId.current === resultId) {
      return;
    }
    sentId.current = resultId;
    captureAnalyticsEvent(client, {
      name: 'saved_result_view',
      properties: { result_type: resultType, channel_count: channelCount },
    });
  }, [client, resultId, resultType, channelCount, enabled]);
}
