type AuthErrorCode =
  | 'INVALID_LOGIN_METHODS_RESPONSE'
  | 'INVALID_GOOGLE_RESPONSE'
  | 'INVALID_VERIFICATION_RESPONSE'
  | 'INVALID_PASSWORD_RESET_RESPONSE'
  | 'INVALID_SESSION_RESPONSE';

const details: Record<AuthErrorCode, { operation: string; message: string }> = {
  INVALID_LOGIN_METHODS_RESPONSE: {
    operation: 'login-methods',
    message: '로그인 수단 응답 형식이 올바르지 않습니다.',
  },
  INVALID_GOOGLE_RESPONSE: {
    operation: 'google-auth',
    message: 'Google 인증 응답 형식이 올바르지 않습니다.',
  },
  INVALID_VERIFICATION_RESPONSE: {
    operation: 'send-verification-code',
    message: '인증 코드 발송 응답 형식이 올바르지 않습니다.',
  },
  INVALID_PASSWORD_RESET_RESPONSE: {
    operation: 'password-reset',
    message: '비밀번호 재설정 응답 형식이 올바르지 않습니다.',
  },
  INVALID_SESSION_RESPONSE: {
    operation: 'get-session',
    message: '인증 세션 응답 형식이 올바르지 않습니다.',
  },
};

export class AuthError extends Error {
  readonly domain = 'auth';
  readonly operation: string;
  readonly code: AuthErrorCode;
  readonly status: number;

  constructor(code: AuthErrorCode, cause: unknown, status: number) {
    super(details[code].message, { cause });
    this.name = 'AuthError';
    this.code = code;
    this.operation = details[code].operation;
    this.status = status;
  }
}
