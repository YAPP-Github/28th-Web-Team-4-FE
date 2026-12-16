/** 기존 서버 코드와 래핑된 오류의 조회 계약을 검증한다. */
import type { DomainError } from '@/shared/lib/error-diagnostics';

import { ApiError, getApiErrorCode, getApiErrorMessage, getErrorStatus } from './api-error';

class TestDomainError extends Error implements DomainError {
  readonly domain = 'test';
  readonly code = 'TEST_FAILED';
  readonly operation = 'submit';
}

it.each(['AUTH-002', 'AUTH-007', 'ONB-007'])('기존 응답과 원인 체인의 %s를 읽는다', (code) => {
  const body = { error: { code, message: '안내 문구' } };
  const apiError = new ApiError({ status: 422, statusText: '' }, body);
  for (const source of [body, apiError]) {
    const wrapped = new TestDomainError('outer', { cause: new Error('inner', { cause: source }) });
    expect(getApiErrorCode(source)).toBe(code);
    expect(getApiErrorCode(wrapped)).toBe(code);
    expect(getApiErrorMessage(wrapped, '기본')).toBe('안내 문구');
  }
  expect(getErrorStatus(new Error('wrapped', { cause: apiError }))).toBe(422);
  expect(getErrorStatus(new Error('wrapped', { cause: { status: 403 } }))).toBe(403);
});

it('순환 원인은 탐색을 종료하고 기본값을 반환한다', () => {
  const error = new Error('private');
  error.cause = new Error('other', { cause: error });
  expect(getErrorStatus(error)).toBeUndefined();
  expect(getApiErrorCode(error)).toBeUndefined();
  expect(getApiErrorMessage(error, '기본')).toBe('기본');
});
