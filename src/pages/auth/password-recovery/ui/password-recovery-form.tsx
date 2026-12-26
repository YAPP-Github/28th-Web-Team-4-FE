/** 이메일로 받은 인증 코드를 확인하는 비밀번호 찾기 폼이다. */
'use client';

import type { JSX } from 'react';
import { ArrowRight } from 'lucide-react';

import { AuthForm } from '@/features/auth/auth-form';
import { usePasswordRecoveryForm } from '@/pages/auth/password-recovery/model/use-password-recovery-form';
import { Button } from '@/shared/ui/button';
import { InputField, type InputFieldFeedback } from '@/shared/ui/input-field';
import { Flex } from '@/shared/ui/layout/flex';
import { Stack } from '@/shared/ui/layout/stack';
import { Text } from '@/shared/ui/text';

const EMAIL_INPUT_ID = 'password-recovery-email';
const CODE_INPUT_ID = 'password-recovery-code';
const TEXT_BUTTON_CLASS_NAME =
  'typo-subtitle-xxs text-text-medium self-center underline underline-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

function getFeedback(
  errorMessage: string | undefined,
  successMessage: string | false,
): InputFieldFeedback | undefined {
  if (errorMessage) {
    return { tone: 'error', message: errorMessage };
  }

  return successMessage ? { tone: 'success', message: successMessage } : undefined;
}

/** 인증을 마치면 복귀 경로를 유지한 채 새 비밀번호 설정으로 이동한다. */
export function PasswordRecoveryForm({ returnTo = '/' }: { returnTo?: string }): JSX.Element {
  const {
    changeCode,
    changeEmail,
    code,
    codeError,
    email,
    emailError,
    goToLogin,
    isPending,
    isSendingCode,
    sendCode,
    step,
    submit,
    verifyCode,
  } = usePasswordRecoveryForm(returnTo);
  const isCodeStep = step !== 'email';
  const isVerified = step === 'verified';

  return (
    <AuthForm
      actions={
        <Stack className="gap-012">
          <Button frame="cta" tone="login" type="submit" disabled={isPending}>
            {isCodeStep ? '비밀번호 찾기' : '인증코드 받기'}
          </Button>
          {isCodeStep ? (
            <button
              type="button"
              className={TEXT_BUTTON_CLASS_NAME}
              disabled={isPending || isVerified}
              onClick={sendCode}
            >
              인증 코드 다시 받기
            </button>
          ) : null}
          <button type="button" className={TEXT_BUTTON_CLASS_NAME} onClick={goToLogin}>
            로그인으로 돌아가기
          </button>
        </Stack>
      }
      title="비밀번호 찾기"
      titleId="password-recovery-title"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Stack className="gap-024">
        <p className="typo-subtitle-xxs text-text-default break-keep">
          비밀번호 재설정을 위해 계정 이메일로 인증 코드가 발송돼요
        </p>
        <Stack className="gap-008">
          <Text
            as="label"
            htmlFor={EMAIL_INPUT_ID}
            variant="body-xl"
            className="text-text-medium self-start"
          >
            이메일
          </Text>
          <InputField
            id={EMAIL_INPUT_ID}
            name="email"
            type="email"
            autoComplete="email"
            placeholder="이메일을 입력해 주세요"
            value={email}
            disabled={isPending}
            onChange={(event) => changeEmail(event.currentTarget.value)}
            feedback={getFeedback(
              emailError,
              isCodeStep && !isSendingCode && '입력하신 이메일로 인증번호를 발송했어요.',
            )}
          />
        </Stack>
        {isCodeStep ? (
          <Stack className="gap-008">
            <Text
              as="label"
              htmlFor={CODE_INPUT_ID}
              variant="body-xl"
              className="text-text-medium self-start"
            >
              인증 코드
            </Text>
            <Flex className="gap-008 items-start">
              <InputField
                id={CODE_INPUT_ID}
                name="verificationCode"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="인증 코드를 입력해 주세요"
                fieldClassName="min-w-0 flex-1"
                value={code}
                readOnly={isVerified}
                disabled={isPending}
                onChange={(event) => changeCode(event.currentTarget.value)}
                feedback={getFeedback(codeError, isVerified && '인증이 완료됐어요.')}
              />
              <Button
                frame="button"
                tone="secondary"
                className="gap-008 h-12"
                disabled={!code || isPending || isVerified}
                rightIcon={<ArrowRight className="size-016" aria-hidden />}
                onClick={verifyCode}
              >
                확인
              </Button>
            </Flex>
          </Stack>
        ) : null}
      </Stack>
    </AuthForm>
  );
}
