/** 전달된 API 오류의 직접 조회 계약을 검증한다. */
import { ApiError, getApiErrorCode, getApiErrorMessage, getErrorStatus } from './api-error';

it.each(['AUTH-002', 'AUTH-007', 'ONB-007'])('기존 응답과 API 오류에서 %s를 읽는다', (code) => {
  const body = { error: { code, message: '안내 문구' } };
  const apiError = new ApiError({ status: 422, statusText: '' }, body);
  for (const source of [body, apiError]) {
    expect(getApiErrorCode(source)).toBe(code);
    expect(getApiErrorMessage(source, '기본')).toBe('안내 문구');
  }
  expect(getErrorStatus(apiError)).toBe(422);
});

it('cause에 있는 필드를 암묵적으로 조회하지 않는다', () => {
  const cause = new ApiError(
    { status: 500, statusText: '' },
    { error: { code: 'TEST', message: '안내' } },
  );
  const error = new Error('wrapped', { cause });
  expect(getErrorStatus(error)).toBeUndefined();
  expect(getApiErrorCode(error)).toBeUndefined();
  expect(getApiErrorMessage(error, '기본')).toBe('기본');
});
