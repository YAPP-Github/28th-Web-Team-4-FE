/** 이메일 인증을 마친 사용자가 새 비밀번호를 설정하는 폼이다. */
'use client';

import { useEffect, useState, type JSX } from 'react';
import { useRouter } from 'next/navigation';

import { AuthForm } from '@/features/auth/auth-form';
import { NewPasswordFields } from '@/features/auth/new-password';
import { usePasswordRecoveryStore } from '@/features/auth/password-recovery';
import { usePasswordResetForm } from '@/pages/auth/password-reset/model/use-password-reset-form';
import { withAuthReturnPath } from '@/shared/lib/auth/auth-return-path';
import { Button } from '@/shared/ui/button';
import { Stack } from '@/shared/ui/layout/stack';

/** 확인된 인증 없이 직접 들어오면 비밀번호 찾기 첫 단계로 돌려보낸다. */
export function PasswordResetForm({ returnTo = '/' }: { returnTo?: string }): JSX.Element | null {
  const router = useRouter();
  // 변경 완료 시 상태를 지워도 첫 단계로 되돌아가지 않도록 진입 시점의 인증만 확인한다.
  const [{ email, resetToken }] = useState(() => usePasswordRecoveryStore.getState());

  useEffect(() => {
    if (!resetToken) {
      router.replace(withAuthReturnPath('/password-recovery', returnTo));
    }
  }, [resetToken, returnTo, router]);

  if (!resetToken) {
    return null;
  }

  return <VerifiedPasswordResetForm email={email} resetToken={resetToken} returnTo={returnTo} />;
}

function VerifiedPasswordResetForm({
  email,
  resetToken,
  returnTo,
}: {
  email: string;
  resetToken: string;
  returnTo: string;
}): JSX.Element {
  const { errorMessage, errors, goToVerification, isSubmitDisabled, register, submit } =
    usePasswordResetForm({ resetToken, returnTo });

  return (
    <AuthForm
      actions={
        <Stack className="gap-012">
          {errorMessage ? (
            <p className="typo-body-lg text-sys-error-default text-center" role="alert">
              {errorMessage}
            </p>
          ) : null}
          <Button frame="cta" tone="login" type="submit" disabled={isSubmitDisabled}>
            비밀번호 변경하기
          </Button>
          <button
            type="button"
            className="typo-subtitle-xxs text-text-medium self-center underline underline-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={isSubmitDisabled}
            onClick={goToVerification}
          >
            이메일 인증 다시 하기
          </button>
        </Stack>
      }
      title="비밀번호 재설정하기"
      titleId="password-reset-title"
      onSubmit={submit}
    >
      <Stack className="gap-024">
        <Stack className="gap-004">
          <strong className="typo-heading-lg text-text-high break-all">{email}</strong>
          <p className="typo-subtitle-xxs text-text-default">로그인에 사용할 비밀번호를 설정해요</p>
        </Stack>
        <NewPasswordFields
          passwordError={errors.password?.message}
          confirmationError={errors.passwordConfirmation?.message}
          register={register}
        />
      </Stack>
    </AuthForm>
  );
}
