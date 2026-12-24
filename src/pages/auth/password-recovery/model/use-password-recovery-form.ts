/** 비밀번호 찾기의 코드 발송·확인과 다음 단계 이동을 관리한다. */
'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';

import { usePasswordRecoveryStore } from '@/features/auth/password-recovery';
import {
  sendPasswordResetCode,
  verifyPasswordResetCode,
} from '@/pages/auth/password-recovery/api/password-reset-code';
import {
  recoveryCodeSchema,
  recoveryEmailSchema,
} from '@/pages/auth/password-recovery/model/password-recovery-schema';
import { getApiErrorCode, getApiErrorMessage } from '@/shared/api/api-error';
import { withAuthReturnPath } from '@/shared/lib/auth/auth-return-path';

const INVALID_OR_EXPIRED_CODE = 'AUTH-007';
const INVALID_OR_EXPIRED_CODE_MESSAGE =
  '인증 코드가 올바르지 않거나 만료되었어요. 다시 확인해 주세요.';

/**
 * 로그인에서 넘긴 이메일로 시작하며 입력값은 메모리에만 둔다.
 * 이메일을 바꾸면 발송·확인 상태를 버리고 첫 단계로 돌아간다.
 */
export function usePasswordRecoveryForm(returnTo: string) {
  const router = useRouter();
  const startRecovery = usePasswordRecoveryStore((state) => state.startRecovery);
  const completeVerification = usePasswordRecoveryStore((state) => state.completeVerification);
  const [email, setEmail] = useState(() => usePasswordRecoveryStore.getState().email);
  const [emailError, setEmailError] = useState<string>();
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string>();
  const [step, setStep] = useState<'email' | 'code' | 'verified'>('email');
  const sendMutation = useMutation({ mutationFn: sendPasswordResetCode });
  const verifyMutation = useMutation({ mutationFn: verifyPasswordResetCode });
  const isPending = sendMutation.isPending || verifyMutation.isPending;

  const changeEmail = (value: string) => {
    setEmail(value);
    setEmailError(undefined);
    setCode('');
    setCodeError(undefined);
    setStep('email');
    startRecovery(value);
  };

  const changeCode = (value: string) => {
    setCode(value.replace(/\D/g, '').slice(0, 6));
    setCodeError(undefined);
  };

  const sendCode = () => {
    if (isPending) {
      return;
    }

    const result = recoveryEmailSchema.safeParse(email);

    if (!result.success) {
      setEmailError(result.error.issues[0]?.message);
      return;
    }

    setEmailError(undefined);
    sendMutation.mutate(result.data, {
      onSuccess: () => {
        setEmail(result.data);
        startRecovery(result.data);
        setCode('');
        setCodeError(undefined);
        setStep('code');
      },
      onError: (error) => {
        setEmailError(getApiErrorMessage(error, '인증 코드를 보내는 중 문제가 발생했습니다.'));
      },
    });
  };

  const verifyCode = () => {
    if (isPending) {
      return;
    }

    const result = recoveryCodeSchema.safeParse(code);

    if (!result.success) {
      setCodeError(result.error.issues[0]?.message);
      return;
    }

    setCodeError(undefined);
    verifyMutation.mutate(
      { email, code: result.data },
      {
        onSuccess: ({ resetToken }) => {
          completeVerification({ email, resetToken });
          setStep('verified');
        },
        onError: (error) => {
          setCodeError(
            getApiErrorCode(error) === INVALID_OR_EXPIRED_CODE
              ? INVALID_OR_EXPIRED_CODE_MESSAGE
              : getApiErrorMessage(error, '인증 코드를 확인하는 중 문제가 발생했습니다.'),
          );
        },
      },
    );
  };

  const submit = () => {
    if (step === 'email') {
      sendCode();
    } else if (step === 'code') {
      // 확인을 누르지 않고 진행하면 같은 검증을 거쳐 코드 오류나 완료 상태를 보여준다.
      verifyCode();
    } else {
      router.push(withAuthReturnPath('/password-recovery/reset', returnTo));
    }
  };

  const goToLogin = () => {
    router.push(withAuthReturnPath('/login', returnTo));
  };

  return {
    changeCode,
    changeEmail,
    code,
    codeError,
    email,
    emailError,
    goToLogin,
    isPending,
    isSendingCode: sendMutation.isPending,
    sendCode,
    step,
    submit,
    verifyCode,
  };
}
