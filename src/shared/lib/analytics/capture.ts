import type { QueryClient } from '@tanstack/react-query';
import type { AnalyticsEvent, AnalyticsEventProperties } from './events';

export type AnalyticsCapture = (event: AnalyticsEvent) => void;

const collectors = new WeakMap<QueryClient, AnalyticsCapture>();

export function configureAnalyticsCapture(client: QueryClient, capture: AnalyticsCapture) {
  collectors.set(client, capture);
  return () => {
    if (collectors.get(client) === capture) {
      collectors.delete(client);
    }
  };
}

type CheckedEvent<E extends AnalyticsEvent> = E extends AnalyticsEvent
  ? {
      properties: Record<
        Exclude<keyof E['properties'], keyof AnalyticsEventProperties<E['name']>>,
        never
      >;
    }
  : never;

export function captureAnalyticsEvent<const E extends AnalyticsEvent>(
  client: QueryClient,
  event: E & CheckedEvent<E>,
): void {
  try {
    collectors.get(client)?.(event);
  } catch {
    // 수집기 오류가 제품 흐름을 중단하지 않도록 한다.
  }
}
