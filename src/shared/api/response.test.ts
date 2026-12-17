/** 직접 fetch의 HTTP 실패와 본문 읽기 오류를 구분한다. */
import { ensureResponseOk, parseJsonResponse } from './response';

describe('API response helpers', () => {
  it('parses a successful JSON response', async () => {
    const response = Response.json({ success: true });

    await expect(parseJsonResponse(response)).resolves.toEqual({ success: true });
  });

  it('preserves the error payload and HTTP status', async () => {
    const response = Response.json(
      { error: { code: 'AUTH-001', message: '인증에 실패했습니다.' } },
      { status: 401, statusText: 'Unauthorized' },
    );

    await expect(ensureResponseOk(response)).rejects.toMatchObject({
      error: { code: 'AUTH-001', message: '인증에 실패했습니다.' },
      status: 401,
      statusText: 'Unauthorized',
      body: { error: { code: 'AUTH-001', message: '인증에 실패했습니다.' } },
    });
  });

  it('preserves HTTP status when an error body is not valid JSON', async () => {
    const response = new Response('upstream failure', {
      status: 502,
      statusText: 'Bad Gateway',
    });

    await expect(parseJsonResponse(response)).rejects.toMatchObject({
      status: 502,
      statusText: 'Bad Gateway',
      body: undefined,
    });
  });

  it.each([new DOMException('cancelled', 'AbortError'), new TypeError('disconnected')])(
    '오류 본문을 읽던 중 발생한 예외를 그대로 전달한다 (%s)',
    async (error) => {
      const response = new Response(null, { status: 503 });
      vi.spyOn(response, 'json').mockRejectedValue(error);
      await expect(ensureResponseOk(response)).rejects.toBe(error);
    },
  );

  it('does not allow response body fields to overwrite Error fields', async () => {
    const body = {
      name: 'ExternalError',
      message: '외부 메시지',
      error: { code: 'AUTH-001', message: '인증에 실패했습니다.' },
    };
    const response = Response.json(body, {
      status: 500,
      statusText: 'Internal Server Error',
    });

    await expect(ensureResponseOk(response)).rejects.toMatchObject({
      name: 'ApiError',
      message: 'HTTP 500 Internal Server Error',
      error: body.error,
      body,
    });
  });
});
