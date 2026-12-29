/** 비밀번호 찾기의 이메일 인증 화면이다. */
import { resolveAuthReturnPath } from '@/shared/lib/auth/auth-return-path';

import { PasswordRecoveryForm } from './password-recovery-form';

type PasswordRecoveryPageProps = {
  searchParams: Promise<{ returnTo?: string | string[] }>;
};

/** 로그인 후 복귀 경로만 URL에서 읽고, 나머지 상태는 메모리에서 이어받는다. */
export async function PasswordRecoveryPage({ searchParams }: PasswordRecoveryPageProps) {
  const { returnTo } = await searchParams;

  return <PasswordRecoveryForm returnTo={resolveAuthReturnPath(returnTo)} />;
}
