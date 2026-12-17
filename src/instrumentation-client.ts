/** 브라우저 API 오류 처리와 분석·모니터링 도구를 초기화한다. */
import { privacyOptions } from '@/shared/lib/analytics/privacy';
import posthog from 'posthog-js';
import * as Sentry from '@sentry/nextjs';

import { setPostHogReady } from '@/shared/lib/analytics/posthog-ready';
import { beforeSendError } from '@/shared/lib/sentry/policy';
import { isProduction } from '@/lib/is-production';
import { getClientAnalyticsConfig } from '@/shared/lib/analytics/analytics-config';
import { registerApiErrorInterceptor } from '@/shared/api/api-error-interceptor';

registerApiErrorInterceptor();

const sentryEnabled = isProduction && process.env.NEXT_PUBLIC_COMPARISON_PERF !== 'true';
const analyticsConfig = getClientAnalyticsConfig();
const posthogProjectToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;

if (analyticsConfig.enabled && posthogProjectToken) {
  try {
    posthog.init(posthogProjectToken, {
      api_host: '/ingest',
      ui_host: 'https://us.posthog.com',
      defaults: '2026-01-30',
      ...privacyOptions,
      capture_exceptions: false,
      debug: analyticsConfig.debug,
      loaded: (client) => {
        // SDK 초기화 이후 첫 자동 pageview 전에 환경을 등록한다.
        client.register({ environment: analyticsConfig.environment });
        setPostHogReady(true);
      },
    });
  } catch {
    setPostHogReady(false);
    // PostHog 초기화 실패가 Sentry 초기화와 제품 시작을 막지 않도록 격리한다.
  }
}

Sentry.init({
  dsn: 'https://396366f523bc72a71dc4e6270037f332@o4511552841711616.ingest.us.sentry.io/4511562876911616',
  enabled: sentryEnabled,
  tracesSampleRate: 0.1,
  // Enable logs to be sent to Sentry
  enableLogs: true,
  replaysOnErrorSampleRate: 1.0,
  replaysSessionSampleRate: 0.1,
  attachStacktrace: true,
  beforeSend: beforeSendError,
  // Add optional integrations for additional features
  integrations: [Sentry.browserTracingIntegration()],
});

if (sentryEnabled) {
  void import('@sentry/nextjs').then((lazyLoadedSentry) => {
    Sentry.addIntegration(lazyLoadedSentry.replayIntegration());
  });
}

// This export will instrument router navigations
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
