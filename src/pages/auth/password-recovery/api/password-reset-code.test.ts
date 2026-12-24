/** 브라우저 프록시 경로의 요청이 개발용 mock 계약과 맞는지 검증한다. */
import { http, HttpResponse } from 'msw';

import { registerApiErrorInterceptor } from '@/shared/api/api-error-interceptor';
import { server } from '@/shared/api/mocks/server';

import { sendPasswordResetCode, verifyPasswordResetCode } from './password-reset-code';

vi.mock('@/shared/api/hey-api', () => ({
  createClientConfig: (config?: Record<string, unknown>) => ({
    ...config,
    baseUrl: 'http://localhost/api/backend',
  }),
}));

beforeAll(() => {
  registerApiErrorInterceptor();
});

it('sends a code without returning account information', async () => {
  await expect(sendPasswordResetCode('member@example.com')).resolves.toBeUndefined();
});

it('returns a reset token for the valid code', async () => {
  await expect(
    verifyPasswordResetCode({ email: 'member@example.com', code: '123456' }),
  ).resolves.toEqual({ resetToken: 'mock-password-reset-token' });
});

it('preserves the invalid or expired code error', async () => {
  await expect(
    verifyPasswordResetCode({ email: 'member@example.com', code: '947604' }),
  ).rejects.toMatchObject({ name: 'ApiError', status: 400, error: { code: 'AUTH-007' } });
});

it('rejects a verification response without a reset token', async () => {
  server.use(
    http.post(/\/password-reset\/email-code\/verify$/, () =>
      HttpResponse.json({ success: true, data: null, error: null, code: null }),
    ),
  );

  await expect(
    verifyPasswordResetCode({ email: 'member@example.com', code: '123456' }),
  ).rejects.toMatchObject({ name: 'AuthError', code: 'INVALID_PASSWORD_RESET_RESPONSE' });
});
