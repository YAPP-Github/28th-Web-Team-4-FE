/** 새 비밀번호와 확인 입력을 규칙 안내·오류와 함께 표시한다. */
import type { JSX } from 'react';
import type { UseFormRegister } from 'react-hook-form';

import { InputField } from '@/shared/ui/input-field';
import { Stack } from '@/shared/ui/layout/stack';

import type { NewPasswordValues } from '@/features/auth/new-password/model/new-password-schema';

const PASSWORD_GUIDE = '비밀번호는 8자 이상으로, 영어·숫자·특수문자를 포함해야 해요';

/**
 * `newPasswordSchema`를 쓰는 react-hook-form의 등록 함수와 오류 문구를 받아 두 입력을 그린다.
 * `errors` 객체는 같은 참조로 변경될 수 있어 React Compiler가 갱신을 놓치지 않도록 문구만 받는다.
 */
export function NewPasswordFields({
  confirmationError,
  passwordError,
  register,
}: {
  confirmationError?: string;
  passwordError?: string;
  register: UseFormRegister<NewPasswordValues>;
}): JSX.Element {
  return (
    <Stack className="gap-012">
      <InputField
        frame="password"
        autoComplete="new-password"
        aria-label="비밀번호"
        placeholder="비밀번호를 입력해 주세요"
        feedback={
          passwordError
            ? { tone: 'error', message: passwordError }
            : { tone: 'info', message: PASSWORD_GUIDE }
        }
        // 비밀번호를 고쳐 확인 값과 같아지면 남아 있던 불일치 오류도 함께 갱신한다.
        {...register('password', { deps: 'passwordConfirmation' })}
      />
      <InputField
        frame="password"
        autoComplete="new-password"
        aria-label="비밀번호 확인"
        placeholder="비밀번호를 다시 입력해 주세요"
        feedback={confirmationError ? { tone: 'error', message: confirmationError } : undefined}
        {...register('passwordConfirmation')}
      />
    </Stack>
  );
}
