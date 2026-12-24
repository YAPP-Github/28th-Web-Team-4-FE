import { http, HttpResponse } from 'msw';

const MOCK_PASSWORD_RESET_CODE = '123456';
const MOCK_PASSWORD_RESET_TOKEN = 'mock-password-reset-token';

function mockSuccess(data: Record<string, string> | null = null) {
  return HttpResponse.json({ success: true, data, error: null, code: null });
}

function mockError(code: string, message: string) {
  return HttpResponse.json(
    { success: false, data: null, error: { code, message, fieldErrors: [] }, code: null },
    { status: 400 },
  );
}

/**
 * 서버에 아직 없는 비밀번호 재설정 API의 제안 계약입니다. (CHA-271)
 * 서버 API가 배포되면 이 핸들러를 제거합니다. 코드 123456만 성공합니다.
 */
const passwordResetHandlers = [
  http.post(/\/api\/v1\/auth\/password-reset\/email-code$/, () => mockSuccess()),
  http.post<never, { code?: string }>(
    /\/api\/v1\/auth\/password-reset\/email-code\/verify$/,
    async ({ request }) => {
      const { code } = await request.json();

      return code === MOCK_PASSWORD_RESET_CODE
        ? mockSuccess({ resetToken: MOCK_PASSWORD_RESET_TOKEN })
        : mockError('AUTH-007', '인증 코드가 올바르지 않거나 만료되었습니다.');
    },
  ),
  http.post<never, { resetToken?: string }>(
    /\/api\/v1\/auth\/password-reset$/,
    async ({ request }) => {
      const { resetToken } = await request.json();

      return resetToken === MOCK_PASSWORD_RESET_TOKEN
        ? mockSuccess()
        : mockError('AUTH-011', '인증 정보가 만료되었습니다. 이메일 인증을 다시 진행해 주세요.');
    },
  ),
];

/**
 * 프론트에서 호출될 API 엔드포인트를 mock 합니다.
 * (핸들러에 없는 요청은 worker/server 설정의 onUnhandledRequest에 따라 bypass 됩니다.)
 */
export const handlers = [
  // origin(host/port)은 환경마다 달라질 수 있으니 path 기준으로 매칭합니다.
  http.get(/\/api\/health-check$/, () => {
    return HttpResponse.text('Hello, Next.js! (mocked by MSW)');
  }),
  ...passwordResetHandlers,
];
