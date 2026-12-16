'use client';

import type { QueryClient } from '@tanstack/react-query';
import { configureAnalyticsCapture, type AnalyticsCapture } from '@/shared/lib/analytics/capture';
import { ANALYTICS_EVENTS as events } from '@/shared/lib/analytics/events';
import { trackClientEvent } from '@/shared/lib/analytics/track-client';

export function connectAnalyticsCapture(client: QueryClient) {
  if (process.env.NODE_ENV !== 'production') {
    if (process.env.NEXT_PUBLIC_COMPARISON_E2E === 'true') {
      const capture = (window as Window & { captureComparisonTestEvent?: AnalyticsCapture })
        .captureComparisonTestEvent;
      if (capture) {
        return configureAnalyticsCapture(client, capture);
      }
    }
    return;
  }
  return configureAnalyticsCapture(client, (event) => {
    const { name, properties } = event;
    if (name === events.channelComparisonStarted) {
      const selection = { selected_channel_count: properties?.selected_channel_count ?? 3 };
      trackClientEvent(name, properties, {
        ga: selection,
        ...(properties?.attempt_id ? {} : { posthog: false }),
      });
    } else {
      trackClientEvent(name, properties, { ga: false });
    }
  });
}
