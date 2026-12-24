/**
 * 인증을 마친 계정의 비밀번호를 변경한다.
 * 서버 명세에 아직 없는 제안 API이므로, 제공되면 생성 SDK 호출로 교체한다.
 */
import { z } from 'zod';

import { AuthError } from '@/features/auth/session/model/auth-error';
import { client } from '@/shared/api/generated/client.gen';

const resetPasswordResponseSchema = z.object({ success: z.literal(true) });

/** 코드 확인에서 받은 토큰으로 새 비밀번호를 저장한다. */
export async function resetPassword({
  resetToken,
  newPassword,
}: {
  resetToken: string;
  newPassword: string;
}): Promise<void> {
  const { data, response } = await client.post<unknown, unknown, true>({
    url: '/api/v1/auth/password-reset',
    body: { resetToken, newPassword },
    headers: { 'Content-Type': 'application/json' },
    throwOnError: true,
  });
  const result = resetPasswordResponseSchema.safeParse(data);

  if (!result.success) {
    throw new AuthError('INVALID_PASSWORD_RESET_RESPONSE', result.error, response.status);
  }
}
