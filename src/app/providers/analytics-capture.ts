'use client';

import type { QueryClient } from '@tanstack/react-query';
import { configureAnalyticsCapture, type AnalyticsCapture } from '@/shared/lib/analytics/capture';
import { sendAnalyticsEvent } from '@/shared/lib/analytics/track-client';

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
  return configureAnalyticsCapture(client, sendAnalyticsEvent);
}
