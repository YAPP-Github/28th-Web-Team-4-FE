'use client';

/** typed event registry를 사용해 GA4와 PostHog 전송을 분기하는 클라이언트 facade. */

import { sendGAEvent } from '@/shared/lib/analytics/google';
import posthog from 'posthog-js';

import { posthogReady } from './posthog-ready';
import { getClientAnalyticsConfig } from './analytics-config';
import {
  ANALYTICS_EVENT_REGISTRY,
  type AnalyticsEvent,
  type AnalyticsEventDefinition,
  type AnalyticsEventKey,
  type AnalyticsEventProperties,
  type ExactAnalyticsEventProperties,
} from './events';

/**
 * 이벤트 key와 일치하는 속성을 registry에 정의된 분석 도구로 전송한다.
 * 비활성 환경에서는 SDK를 호출하지 않으며 호출부는 실제 SDK 이름을 알지 않는다.
 *
 * @param eventKey 내부 이벤트 key
 * @param properties 이벤트별 허용 속성
 */
export function trackClientEvent<
  EventKey extends AnalyticsEventKey,
  Properties extends AnalyticsEventProperties<NoInfer<EventKey>>,
>(eventKey: EventKey, properties: ExactAnalyticsEventProperties<EventKey, Properties>): void {
  // 제네릭 호출부에서 검증한 이름과 속성을 판별 유니온으로 묶는다.
  sendAnalyticsEvent({ name: eventKey, properties } as AnalyticsEvent);
}

/** 직접 호출과 QueryClient 수집기 모두 같은 전송 정책을 사용한다. */
export function sendAnalyticsEvent({ name: eventKey, properties }: AnalyticsEvent): void {
  const analyticsConfig = getClientAnalyticsConfig();

  if (!analyticsConfig.enabled) {
    return;
  }

  const definition: AnalyticsEventDefinition = ANALYTICS_EVENT_REGISTRY[eventKey];
  const propertiesWithMetadata = {
    ...properties,
    event_version: definition.version,
    environment: analyticsConfig.environment,
    feature_area: definition.featureArea,
  };

  const comparisonStart = eventKey === 'channel_comparison_started';
  if (
    'posthogEventName' in definition &&
    posthogReady &&
    (!comparisonStart || properties.attempt_id)
  ) {
    try {
      posthog.capture(definition.posthogEventName, propertiesWithMetadata);
    } catch {
      // 분석 실패가 GA 전송과 사용자 동작을 막지 않도록 격리한다.
    }
  }

  if (
    'ga4EventName' in definition &&
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID &&
    typeof window !== 'undefined' &&
    Array.isArray(window.dataLayer)
  ) {
    try {
      sendGAEvent(
        'event',
        definition.ga4EventName,
        comparisonStart
          ? { selected_channel_count: properties.selected_channel_count }
          : propertiesWithMetadata,
      );
    } catch {
      // 분석 실패가 이후 화면 이동과 저장 완료 처리를 막지 않도록 격리한다.
    }
  }
}
