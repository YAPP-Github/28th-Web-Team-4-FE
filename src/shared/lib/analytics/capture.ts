import type { QueryClient } from '@tanstack/react-query';
import type { AnalyticsEventName } from './events';

export type AnalyticsEvent = {
  name: AnalyticsEventName;
  properties?: Record<string, string | number | boolean>;
};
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

export function captureAnalyticsEvent(client: QueryClient, event: AnalyticsEvent): void {
  try {
    collectors.get(client)?.(event);
  } catch {
    // 수집기 오류가 제품 흐름을 중단하지 않도록 한다.
  }
}
