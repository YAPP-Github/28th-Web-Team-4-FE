/** 클라이언트 instrumentation의 PostHog 환경 guard와 초기화 옵션을 검증한다. */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PostHog, PostHogConfig } from 'posthog-js';

import type { ClientAnalyticsConfig } from '@/shared/lib/analytics/analytics-config';

const {
  getClientAnalyticsConfigMock,
  posthogInitMock,
  posthogRegisterMock,
  sentryAddIntegrationMock,
  sentryBrowserTracingIntegrationMock,
  sentryCaptureRouterTransitionStartMock,
  sentryConsoleLoggingIntegrationMock,
  sentryInitMock,
  sentryReplayIntegrationMock,
  registerApiErrorInterceptorMock,
} = vi.hoisted(() => ({
  getClientAnalyticsConfigMock: vi.fn<() => ClientAnalyticsConfig>(),
  posthogInitMock: vi.fn<(token: string, options: Partial<PostHogConfig>) => void>(),
  posthogRegisterMock: vi.fn<(properties: Record<string, unknown>) => void>(),
  sentryAddIntegrationMock: vi.fn<(integration: unknown) => void>(),
  sentryBrowserTracingIntegrationMock: vi.fn<() => unknown>(),
  sentryCaptureRouterTransitionStartMock: vi.fn<() => void>(),
  sentryConsoleLoggingIntegrationMock: vi.fn<(options: unknown) => unknown>(),
  sentryInitMock: vi.fn<(options: unknown) => void>(),
  sentryReplayIntegrationMock: vi.fn<() => unknown>(),
  registerApiErrorInterceptorMock: vi.fn<() => void>(),
}));

vi.mock('posthog-js', () => ({
  default: {
    init: posthogInitMock,
    register: posthogRegisterMock,
  },
}));

vi.mock('@sentry/nextjs', () => ({
  addIntegration: sentryAddIntegrationMock,
  browserTracingIntegration: sentryBrowserTracingIntegrationMock,
  captureRouterTransitionStart: sentryCaptureRouterTransitionStartMock,
  consoleLoggingIntegration: sentryConsoleLoggingIntegrationMock,
  init: sentryInitMock,
  replayIntegration: sentryReplayIntegrationMock,
}));

vi.mock('@/shared/lib/analytics/analytics-config', () => ({
  getClientAnalyticsConfig: getClientAnalyticsConfigMock,
}));

vi.mock('@/shared/api/api-error-interceptor', () => ({
  registerApiErrorInterceptor: registerApiErrorInterceptorMock,
}));

describe('instrumentation-client', () => {
  beforeEach(() => {
    vi.resetModules();
    posthogInitMock.mockReset();
    posthogInitMock.mockImplementation((_token, options) => {
      options.loaded?.({ register: posthogRegisterMock } as unknown as PostHog);
    });
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN', 'ph_test');
    getClientAnalyticsConfigMock.mockReturnValue({
      enabled: true,
      debug: true,
      environment: 'staging',
    });
  });

  it('PostHog 초기화가 실패해도 Sentry와 API 오류 감시는 초기화한다', async () => {
    posthogInitMock.mockImplementation(() => {
      throw new Error('PostHog init failed');
    });

    await expect(import('./instrumentation-client')).resolves.toBeDefined();

    expect((await import('./shared/lib/analytics/posthog-ready')).posthogReady).toBe(false);
    expect(posthogRegisterMock).not.toHaveBeenCalled();
    expect(sentryInitMock).toHaveBeenCalledOnce();
    expect(registerApiErrorInterceptorMock).toHaveBeenCalledOnce();
  });

  it('Sentry 수집 설정은 기본값을 사용하고 오류 보고 정책을 등록한다', async () => {
    await import('./instrumentation-client');
    const options = sentryInitMock.mock.calls[0]?.[0];
    expect(options).not.toHaveProperty('dataCollection');
    expect(options).not.toHaveProperty('sendDefaultPii');
    expect(options).toHaveProperty('beforeSend', expect.any(Function));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('활성 환경에서 PostHog를 초기화하고 환경을 공통 속성으로 등록한다', async () => {
    await import('./instrumentation-client');

    expect((await import('./shared/lib/analytics/posthog-ready')).posthogReady).toBe(true);
    expect(posthogInitMock).toHaveBeenCalledOnce();
    expect(posthogInitMock).toHaveBeenCalledWith(
      'ph_test',
      expect.objectContaining({
        api_host: '/ingest',
        ui_host: 'https://us.posthog.com',
        defaults: '2026-01-30',
        before_send: expect.any(Function),
        capture_exceptions: false,
        debug: true,
        loaded: expect.any(Function),
      }),
    );
    expect(posthogRegisterMock).toHaveBeenCalledWith({ environment: 'staging' });
    expect(posthogInitMock.mock.invocationCallOrder[0]).toBeLessThan(
      posthogRegisterMock.mock.invocationCallOrder[0],
    );
  });

  it('비활성 환경에서는 PostHog를 초기화하지 않는다', async () => {
    getClientAnalyticsConfigMock.mockReturnValue({
      enabled: false,
      debug: false,
      environment: 'development',
    });

    await import('./instrumentation-client');

    expect(posthogInitMock).not.toHaveBeenCalled();
    expect((await import('./shared/lib/analytics/posthog-ready')).posthogReady).toBe(false);
    expect(posthogRegisterMock).not.toHaveBeenCalled();
    expect(sentryInitMock).toHaveBeenCalledOnce();
    expect(registerApiErrorInterceptorMock).toHaveBeenCalledOnce();
  });

  it('project token이 없으면 활성 환경에서도 PostHog를 초기화하지 않는다', async () => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN', undefined);

    await import('./instrumentation-client');

    expect(posthogInitMock).not.toHaveBeenCalled();
    expect((await import('./shared/lib/analytics/posthog-ready')).posthogReady).toBe(false);
    expect(posthogRegisterMock).not.toHaveBeenCalled();
  });
});
