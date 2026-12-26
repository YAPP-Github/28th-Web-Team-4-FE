/** 비밀번호 찾기의 새 비밀번호 설정 화면이다. */
import { resolveAuthReturnPath } from '@/shared/lib/auth/auth-return-path';

import { PasswordResetForm } from './password-reset-form';

type PasswordResetPageProps = {
  searchParams: Promise<{ returnTo?: string | string[] }>;
};

/** 로그인 후 복귀 경로만 URL에서 읽고, 나머지 상태는 메모리에서 이어받는다. */
export async function PasswordResetPage({ searchParams }: PasswordResetPageProps) {
  const { returnTo } = await searchParams;

  return <PasswordResetForm returnTo={resolveAuthReturnPath(returnTo)} />;
}
