/** 브라우저 프록시 경로의 요청이 개발용 mock 계약과 맞는지 검증한다. */
import { registerApiErrorInterceptor } from '@/shared/api/api-error-interceptor';

import { resetPassword } from './reset-password';

vi.mock('@/shared/api/hey-api', () => ({
  createClientConfig: (config?: Record<string, unknown>) => ({
    ...config,
    baseUrl: 'http://localhost/api/backend',
  }),
}));

beforeAll(() => {
  registerApiErrorInterceptor();
});

it('changes the password with the verified token', async () => {
  await expect(
    resetPassword({ resetToken: 'mock-password-reset-token', newPassword: 'Password1!' }),
  ).resolves.toBeUndefined();
});

it('rejects an unknown token with an API error', async () => {
  await expect(
    resetPassword({ resetToken: 'unknown', newPassword: 'Password1!' }),
  ).rejects.toMatchObject({ name: 'ApiError', status: 400 });
});
