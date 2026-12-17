import * as Sentry from '@sentry/nextjs';

import { loginMethods } from '@/shared/api/generated';
import { ApiError } from '@/shared/api/api-error';

import { isTrustedMutation, upstreamErrorResponse } from './route-utils';

vi.mock('@sentry/nextjs', () => ({
  captureException: vi.fn<typeof Sentry.captureException>(),
}));

const captureExceptionMock = vi.mocked(Sentry.captureException);

describe('auth BFF mutation origin checks', () => {
  beforeEach(() => {
    vi.stubEnv('BFF_ALLOWED_ORIGINS', 'https://chaeso-zip.com,http://localhost:3000');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('accepts a same-origin browser request', () => {
    const request = new Request('https://chaeso-zip.com/api/auth/login', {
      headers: {
        origin: 'https://chaeso-zip.com',
        'sec-fetch-site': 'same-origin',
      },
    });

    expect(isTrustedMutation(request)).toBe(true);
  });

  it('accepts an allowed public origin when the request URL uses an internal host', () => {
    const request = new Request('https://internal-next-service/api/auth/login', {
      headers: {
        origin: 'https://chaeso-zip.com',
        'sec-fetch-site': 'same-origin',
      },
    });

    expect(isTrustedMutation(request)).toBe(true);
  });

  it('rejects a mismatched origin', () => {
    const request = new Request('https://chaeso-zip.com/api/auth/login', {
      headers: {
        origin: 'https://attacker.example',
        'sec-fetch-site': 'same-origin',
      },
    });

    expect(isTrustedMutation(request)).toBe(false);
  });

  it('accepts a browser request with a none fetch site', () => {
    const request = new Request('https://chaeso-zip.com/api/auth/login', {
      headers: { 'sec-fetch-site': 'none' },
    });

    expect(isTrustedMutation(request)).toBe(true);
  });

  it('rejects a same-site fetch', () => {
    const request = new Request('https://chaeso-zip.com/api/auth/login', {
      headers: {
        origin: 'https://chaeso-zip.com',
        'sec-fetch-site': 'same-site',
      },
    });

    expect(isTrustedMutation(request)).toBe(false);
  });

  it('rejects a cross-site fetch even without an Origin header', () => {
    const request = new Request('https://chaeso-zip.com/api/auth/login', {
      headers: { 'sec-fetch-site': 'cross-site' },
    });

    expect(isTrustedMutation(request)).toBe(false);
  });

  it('rejects a request without a fetch site header', () => {
    const request = new Request('https://chaeso-zip.com/api/auth/login', {
      headers: { origin: 'https://chaeso-zip.com' },
    });

    expect(isTrustedMutation(request)).toBe(false);
  });
});

describe('auth BFF upstream errors', () => {
  it('preserves a valid upstream error payload', async () => {
    const error = {
      success: false,
      error: {
        code: 'AUTH-001',
        message: '인증 정보가 올바르지 않습니다.',
        fieldErrors: [],
      },
    };

    const response = upstreamErrorResponse(error, 401);

    expect(response.status).toBe(401);
    expect(captureExceptionMock).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toEqual(error);
  });

  it('SDK 오류의 상태와 원본 JSON만 전달하고 잘못된 본문에는 기본 오류를 사용한다', async () => {
    const response = new Response(null, { status: 401 });
    const body = { success: false, error: { code: 'AUTH-002', message: '가입된 이메일입니다.' } };
    const { error } = await loginMethods({
      body: { email: 'member@example.test' },
      fetch: vi.fn<typeof fetch>().mockResolvedValue(Response.json(body, { status: 401 })),
    });
    expect(error).toBeInstanceOf(ApiError);
    const result = upstreamErrorResponse(error);
    expect(result.status).toBe(401);
    await expect(result.json()).resolves.toEqual(body);
    const invalid = upstreamErrorResponse(new ApiError(response, 'invalid'));
    await expect(invalid.json()).resolves.toMatchObject({ error: { code: 'BFF-002' } });
    expect(captureExceptionMock).not.toHaveBeenCalled();
  });

  it('reports the named auth operation for upstream failures', () => {
    upstreamErrorResponse(new Error('failed'), 503, 'google-auth');
    expect(captureExceptionMock).toHaveBeenCalledWith(expect.any(Error), {
      tags: { feature: 'auth-bff', 'http.status_code': 503, operation: 'google-auth' },
    });
  });

  it('reports unexpected upstream server errors', () => {
    const error = new Error('upstream unavailable');

    const response = upstreamErrorResponse(error);

    expect(response.status).toBe(502);
    expect(captureExceptionMock).toHaveBeenCalledWith(error, {
      tags: {
        feature: 'auth-bff',
        'http.status_code': 502,
        operation: 'upstream-error-response',
      },
    });
  });

  it.each([{ success: false }, { success: false, error: null }])(
    'returns the BFF fallback for a malformed upstream error',
    async (error) => {
      const response = upstreamErrorResponse(error, 401);

      expect(response.status).toBe(401);
      expect(captureExceptionMock).not.toHaveBeenCalled();
      await expect(response.json()).resolves.toEqual({
        success: false,
        error: {
          code: 'BFF-002',
          message: '인증 서버 요청 중 문제가 발생했습니다.',
          fieldErrors: [],
        },
      });
    },
  );
});
