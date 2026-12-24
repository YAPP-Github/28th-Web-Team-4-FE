'use client';

import type { JSX } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { AuthForm } from '@/features/auth/auth-form';
import { NewPasswordFields } from '@/features/auth/new-password';
import {
  SignupStepActions,
  useSignupDraftStore,
  useSignupStepGuard,
} from '@/features/auth/signup-flow';
import { Stack } from '@/shared/ui/layout/stack';
import { useSignupPasswordForm } from '@/pages/auth/signup-password/model/use-signup-password-form';

export function SignupPasswordForm(): JSX.Element | null {
  const canAccessStep = useSignupStepGuard('password');
  const { email, savedPassword } = useSignupDraftStore(
    useShallow((state) => ({
      email: state.identity?.email ?? '',
      savedPassword: state.identity?.method === 'email' ? state.identity.password : '',
    })),
  );

  if (!canAccessStep) {
    return null;
  }

  return <HydratedSignupPasswordForm email={email} initialPassword={savedPassword} />;
}

function HydratedSignupPasswordForm({
  email,
  initialPassword,
}: {
  email: string;
  initialPassword: string;
}): JSX.Element {
  const { errors, goToPreviousStep, register, submit } = useSignupPasswordForm({
    email,
    initialPassword,
  });

  return (
    <AuthForm
      actions={<SignupStepActions onPrevious={goToPreviousStep} />}
      title="비밀번호 설정하기"
      titleId="signup-password-title"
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
