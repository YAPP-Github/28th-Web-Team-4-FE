import { loginMethods } from '@/shared/api/generated';

import { getAuthEmailMethods } from './resolve-auth-email';

vi.mock('@/shared/api/generated', () => ({
  loginMethods: vi.fn<typeof loginMethods>(),
}));

const loginMethodsMock = vi.mocked(loginMethods);

function loginMethodsResponse(methods: ('LOCAL' | 'GOOGLE')[]) {
  return {
    data: { success: true, data: { methods }, error: null, code: null },
    response: new Response(null, { status: 200 }),
  };
}

describe('auth email API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('응답 본문이 null이면 상태와 검증 원인을 가진 인증 오류를 반환한다', async () => {
    loginMethodsMock.mockResolvedValue({
      data: null,
      response: new Response(null, { status: 200 }),
    } as unknown as ReturnType<typeof loginMethodsResponse>);
    await expect(getAuthEmailMethods('member@example.com')).rejects.toMatchObject({
      name: 'AuthError',
      code: 'INVALID_LOGIN_METHODS_RESPONSE',
      status: 200,
      cause: expect.any(Error),
    });
  });

  it('preserves the validation cause for invalid login methods', async () => {
    loginMethodsMock.mockResolvedValue({
      ...loginMethodsResponse([]),
      data: { success: true, data: { methods: ['INVALID'] }, error: null, code: null },
    } as unknown as ReturnType<typeof loginMethodsResponse>);
    await expect(getAuthEmailMethods('member@example.com')).rejects.toMatchObject({
      name: 'AuthError',
      code: 'INVALID_LOGIN_METHODS_RESPONSE',
      status: 200,
      cause: expect.any(Error),
    });
  });

  it('returns the available login methods for an account', async () => {
    loginMethodsMock.mockResolvedValue(loginMethodsResponse(['LOCAL']));

    await expect(getAuthEmailMethods('member@example.com')).resolves.toEqual(['LOCAL']);
  });
});
