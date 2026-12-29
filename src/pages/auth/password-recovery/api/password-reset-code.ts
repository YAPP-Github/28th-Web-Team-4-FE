/**
 * 비밀번호 재설정 인증 코드를 발송하고 확인한다.
 * 서버 명세에 아직 없는 제안 API이므로, 제공되면 생성 SDK 호출로 교체한다.
 */
import { z } from 'zod';

import { AuthError } from '@/features/auth/session/model/auth-error';
import { client } from '@/shared/api/generated/client.gen';

const sendCodeResponseSchema = z.object({ success: z.literal(true) });

const verifyCodeResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({ resetToken: z.string().min(1) }),
});

/** 계정 존재 여부와 관계없이 같은 성공 응답을 받는다. */
export async function sendPasswordResetCode(email: string): Promise<void> {
  const { data, response } = await client.post<unknown, unknown, true>({
    url: '/api/v1/auth/password-reset/email-code',
    body: { email },
    headers: { 'Content-Type': 'application/json' },
    throwOnError: true,
  });
  const result = sendCodeResponseSchema.safeParse(data);

  if (!result.success) {
    throw new AuthError('INVALID_PASSWORD_RESET_RESPONSE', result.error, response.status);
  }
}

/** 코드가 맞으면 새 비밀번호 설정에 한 번 사용할 토큰을 반환한다. */
export async function verifyPasswordResetCode({
  email,
  code,
}: {
  email: string;
  code: string;
}): Promise<{ resetToken: string }> {
  const { data, response } = await client.post<unknown, unknown, true>({
    url: '/api/v1/auth/password-reset/email-code/verify',
    body: { email, code },
    headers: { 'Content-Type': 'application/json' },
    throwOnError: true,
  });
  const result = verifyCodeResponseSchema.safeParse(data);

  if (!result.success) {
    throw new AuthError('INVALID_PASSWORD_RESET_RESPONSE', result.error, response.status);
  }

  return result.data.data;
}
