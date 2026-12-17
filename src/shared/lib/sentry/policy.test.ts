/** Sentry의 오류 필터와 진단 태그를 검증한다. */
import * as Sentry from '@sentry/nextjs';
import { getChannel, getChannels } from '@/shared/api/generated';
import { registerApiErrorInterceptor } from '@/shared/api/api-error-interceptor';
import { captureQueryError } from './error-reporting';
import { beforeSendError } from './policy';

it('진단 태그 외에 SDK가 만든 메시지와 요청, 스택, breadcrumb는 변경하지 않는다', () => {
  const input = {
    type: undefined,
    request: { url: '/recommend/detail?page=2' },
    breadcrumbs: [{ category: 'fetch', data: { url: '/api/v1/channels/42' } }],
    exception: {
      values: [
        {
          type: 'SyntaxError',
          value: 'Unexpected token',
          stacktrace: { frames: [{ filename: '/app.js?v=1' }] },
        },
      ],
    },
    tags: { feature: 'channel-detail' },
  };
  const error = Object.assign(new SyntaxError('Unexpected token'), { status: 200 });
  const event = beforeSendError(structuredClone(input), { originalException: error });
  expect(event).toEqual({
    ...input,
    tags: { ...input.tags, error_kind: 'response_validation', http_status: 200 },
  });
});

it('예상된 HTTP 오류와 취소는 제외하고 일반 코드 오류는 보존한다', () => {
  expect(
    beforeSendError(
      { type: undefined },
      { originalException: Object.assign(new Error('auth'), { status: 401 }) },
    ),
  ).toBeNull();
  expect(
    beforeSendError(
      { type: undefined },
      { originalException: new DOMException('cancel', 'AbortError') },
    ),
  ).toBeNull();
  expect(
    beforeSendError(
      { type: undefined },
      { originalException: new Error('upload', { cause: new TypeError('Failed to fetch') }) },
    ),
  ).toBeNull();
  expect(
    beforeSendError({ type: undefined }, { originalException: new TypeError('programming error') }),
  ).not.toBeNull();
});

it('도메인 오류가 감싼 SDK 원인에서 요청 템플릿과 응답 상태를 확인한다', async () => {
  registerApiErrorInterceptor();
  const result = await getChannel({
    path: { id: 'private-channel-id' },
    fetch: () => Promise.resolve(new Response(null, { status: 500 })),
  });
  const wrapped = new Error('채널 조회 실패', { cause: result.error });
  const event = beforeSendError({ type: undefined }, { originalException: wrapped });
  expect(event?.tags).toMatchObject({
    api_endpoint: '/api/v1/channels/{id}',
    api_method: 'GET',
    http_status: 500,
    error_kind: 'http',
  });
});

it('도메인 오류는 Query 작업명 대신 실패한 작업, 단계, 코드가 남는다', () => {
  const error = Object.assign(new Error('업로드 실패'), {
    domain: 'recommend-onboarding',
    operation: 'performance-file-upload',
    code: 'UPLOAD_FAILED',
    stage: 'upload',
    status: 503,
  });
  const event = beforeSendError(
    { type: undefined, tags: { operation: 'mutation', feature: 'api-client' } },
    { originalException: error },
  );
  expect(event?.tags).toMatchObject({
    domain: 'recommend-onboarding',
    operation: 'performance-file-upload',
    error_code: 'UPLOAD_FAILED',
    stage: 'upload',
    http_status: 503,
    error_kind: 'http',
  });
});

it('실제 SDK 전송 시 HTTP 실패와 응답 파싱 실패를 구분하고 원인 스택을 유지한다', async () => {
  const events: unknown[] = [];
  onTestFinished(async () => {
    await Sentry.close(2000);
  });
  Sentry.init({
    dsn: 'https://public@example.invalid/1',
    beforeSend: beforeSendError,
    transport: () => ({
      send: (envelope: [unknown, [{ type: string }, unknown][]]) => {
        for (const [header, payload] of envelope[1]) {
          if (header.type === 'event') {
            events.push(payload);
          }
        }
        return Promise.resolve({});
      },
      flush: () => Promise.resolve(true),
    }),
  });
  Sentry.captureException(new Error('업로드 실패', { cause: new Error('원본 업로드 오류') }));
  registerApiErrorInterceptor();
  const failed = await getChannel({
    path: { id: 'channel-42' },
    fetch: () => Promise.resolve(new Response(null, { status: 503 })),
  });
  captureQueryError(failed.error, 'query');
  const invalid = await getChannels({
    fetch: () =>
      Promise.resolve(new Response('{', { headers: { 'content-type': 'application/json' } })),
  });
  captureQueryError(invalid.error, 'query');
  Sentry.captureException(new Error('취소', { cause: new DOMException('cancel', 'AbortError') }));
  await Sentry.flush(2000);
  const payload = JSON.stringify(events);
  expect(events).toHaveLength(3);
  expect(events).not.toContainEqual(
    expect.objectContaining({
      exception: expect.objectContaining({
        values: expect.arrayContaining([expect.objectContaining({ value: '취소' })]),
      }),
    }),
  );
  expect(payload).toContain('원본 업로드 오류');
  expect(payload).toContain('stacktrace');
  expect(payload).toContain('"api_endpoint":"/api/v1/channels/{id}"');
  expect(payload).toContain('"api_method":"GET"');
  expect(payload).toContain('"http_status":503');
  expect(payload).toContain('"http_status":200');
  expect(payload).toContain('"error_kind":"response_validation"');
});
