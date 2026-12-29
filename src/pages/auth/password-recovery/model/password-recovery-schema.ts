/** 비밀번호 찾기의 이메일과 인증 코드 입력 규칙이다. */
import { z } from 'zod';

/** 앞뒤 공백을 제거한 이메일을 반환한다. */
export const recoveryEmailSchema = z
  .string()
  .trim()
  .min(1, '이메일을 입력해 주세요.')
  .email('이메일 형식을 확인해 주세요.');

/** 6자리 숫자 인증 코드만 허용한다. */
export const recoveryCodeSchema = z
  .string()
  .min(1, '인증 코드를 입력해 주세요.')
  .regex(/^\d{6}$/, '인증 코드는 6자리 숫자로 입력해 주세요.');
