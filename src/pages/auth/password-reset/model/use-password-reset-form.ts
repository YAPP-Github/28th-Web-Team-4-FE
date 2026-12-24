/** 새 비밀번호 검증과 변경 요청, 완료 후 로그인 이동을 관리한다. */
'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';

import { newPasswordSchema, type NewPasswordValues } from '@/features/auth/new-password';
import { usePasswordRecoveryStore } from '@/features/auth/password-recovery';
import { resetPassword } from '@/pages/auth/password-reset/api/reset-password';
import { getApiErrorMessage } from '@/shared/api/api-error';
import { withAuthReturnPath } from '@/shared/lib/auth/auth-return-path';
import { showToast } from '@/shared/ui/toast';

/** 변경에 성공하면 메모리의 인증 상태를 지우고 복귀 경로와 함께 로그인으로 보낸다. */
export function usePasswordResetForm({
  resetToken,
  returnTo,
}: {
  resetToken: string;
  returnTo: string;
}) {
  const router = useRouter();
  const resetRecovery = usePasswordRecoveryStore((state) => state.resetRecovery);
  const resetMutation = useMutation({ mutationFn: resetPassword });
  const {
    formState: { errors },
    handleSubmit,
    register,
  } = useForm<NewPasswordValues>({
    defaultValues: { password: '', passwordConfirmation: '' },
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    resolver: zodResolver(newPasswordSchema),
  });

  const submit = handleSubmit(({ password }) => {
    resetMutation.mutate(
      { resetToken, newPassword: password },
      {
        onSuccess: () => {
          resetRecovery();
          showToast({
            id: 'password-reset-success',
            description: '비밀번호가 변경됐어요. 새 비밀번호로 로그인해 주세요.',
            type: 'success',
          });
          router.replace(withAuthReturnPath('/login', returnTo));
        },
      },
    );
  });

  const goToVerification = () => {
    router.push(withAuthReturnPath('/password-recovery', returnTo));
  };

  return {
    errorMessage: resetMutation.error
      ? getApiErrorMessage(resetMutation.error, '비밀번호를 변경하는 중 문제가 발생했습니다.')
      : undefined,
    errors,
    goToVerification,
    // 성공 후 로그인 화면으로 바뀌기 전까지 중복 제출을 막는다.
    isSubmitDisabled: resetMutation.isPending || resetMutation.isSuccess,
    register,
    submit,
  };
}
