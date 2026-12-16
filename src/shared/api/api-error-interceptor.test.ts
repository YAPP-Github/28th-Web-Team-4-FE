/** 생성 SDK의 두 오류 반환 방식과 직접 fetch의 계약을 실제 응답으로 검증한다. */
import { http, HttpResponse } from 'msw';

import { getChannels } from './generated';
import { client } from './generated/client.gen';
import { server } from './mocks/server';
import { ApiError, getApiErrorCode, getApiErrorMessage, getErrorStatus } from './api-error';
import { registerApiErrorInterceptor } from './api-error-interceptor';
import { parseJsonResponse } from './response';

const baseUrl = 'https://api.example.test';
const url = `${baseUrl}/api/v1/channels`;

beforeAll(() => {
  registerApiErrorInterceptor();
});

it('동일 클라이언트에 인터셉터를 중복 등록하지 않는다', () => {
  const count = client.interceptors.error.fns.length;
  registerApiErrorInterceptor();
  registerApiErrorInterceptor();
  expect(client.interceptors.error.fns).toHaveLength(count);
});

it.each([400, 401, 403, 422, 500, 503])(
  'SDK와 fetch에서 HTTP %i와 본문을 보존한다',
  async (status) => {
    const body = {
      success: false,
      error: { code: 'AUTH-007', message: '인증 코드가 일치하지 않습니다.' },
      name: 'ExternalError',
      message: 'private',
      stack: 'external stack',
    };
    server.use(http.get(url, () => HttpResponse.json(body, { status, statusText: 'Failure' })));

    const result = await getChannels({ baseUrl, throwOnError: false });
    const thrown: unknown = await getChannels({ baseUrl, throwOnError: true }).catch(
      (error: unknown) => error,
    );
    const direct = await parseJsonResponse(await fetch(url)).catch((error: unknown) => error);

    for (const error of [result.error, thrown, direct]) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({
        status,
        statusText: 'Failure',
        body,
        error: body.error,
        name: 'ApiError',
        message: `HTTP ${status} Failure`,
      });
      expect(error).not.toHaveProperty('stack', body.stack);
      expect(JSON.stringify(error)).not.toContain('private');
      expect(getErrorStatus(error)).toBe(status);
      expect(getApiErrorCode(error)).toBe(body.error.code);
      expect(getApiErrorMessage(error, 'fallback')).toBe(body.error.message);
    }
  },
);

it('JSON이 아닌 502 응답에서도 SDK가 HTTP 상태를 보존한다', async () => {
  server.use(http.get(url, () => HttpResponse.text('gateway', { status: 502 })));
  await expect(getChannels({ baseUrl, throwOnError: true })).rejects.toMatchObject({
    name: 'ApiError',
    status: 502,
  });
  const { error } = await getChannels({ baseUrl });
  expect(error).toBeInstanceOf(ApiError);
  expect(getErrorStatus(error)).toBe(502);
  expect(getApiErrorMessage(error, 'fallback')).toBe('fallback');
});

it('성공 응답의 JSON 파싱 실패는 원래 SyntaxError와 실제 상태를 유지한다', async () => {
  server.use(
    http.get(url, () =>
      HttpResponse.text('{', { headers: { 'content-type': 'application/json' } }),
    ),
  );
  const { error } = await getChannels({ baseUrl });
  const thrown: unknown = await getChannels({ baseUrl, throwOnError: true }).catch(
    (cause: unknown) => cause,
  );
  const direct = await parseJsonResponse(await fetch(url)).catch((cause: unknown) => cause);
  for (const cause of [error, thrown, direct]) {
    expect(cause).toBeInstanceOf(SyntaxError);
    expect(getErrorStatus(new Error('wrapped', { cause }))).toBe(200);
  }
});

it.each([new TypeError('Failed to fetch'), new DOMException('cancelled', 'AbortError')])(
  '네트워크·취소 예외를 교체하지 않는다 (%s)',
  async (error) => {
    const options = { baseUrl, fetch: vi.fn<typeof fetch>().mockRejectedValue(error) };
    expect((await getChannels(options)).error).toBe(error);
    await expect(getChannels({ ...options, throwOnError: true })).rejects.toBe(error);
    expect(getErrorStatus(error)).toBeUndefined();
  },
);

it('응답 변환 실패는 원본 객체에 실제 상태를 연결한다', async () => {
  server.use(http.get(url, () => HttpResponse.json({})));
  const cause = new TypeError('transform');
  const result = await getChannels({ baseUrl, responseTransformer: () => Promise.reject(cause) });
  expect(result.error).toBe(cause);
  expect(getErrorStatus(cause)).toBe(200);
});
