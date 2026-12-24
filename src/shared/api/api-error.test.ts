/** 전달된 API 오류의 직접 조회 계약을 검증한다. */
import { ApiError, getApiErrorCode, getApiErrorMessage, getErrorStatus } from './api-error';

it.each(['AUTH-002', 'AUTH-007', 'ONB-007'])('기존 응답과 API 오류에서 %s를 읽는다', (code) => {
  const body = { error: { code, message: '안내 문구' } };
  const apiError = new ApiError({ status: 422, statusText: '' }, body);
  for (const source of [body, apiError]) {
    expect(getApiErrorCode(source)).toBe(code);
  }
  expect(getErrorStatus(apiError)).toBe(422);
});

describe('getApiErrorMessage', () => {
  it.each([
    [
      'AUTH-003',
      '이메일 또는 비밀번호가 올바르지 않습니다.',
      '이메일 또는 비밀번호가 올바르지 않아요.',
    ],
    [
      'AUTH-007',
      '인증 코드가 올바르지 않거나 만료되었습니다.',
      '인증 코드가 올바르지 않거나 만료되었어요. 다시 확인해 주세요.',
    ],
    [
      'ONB-007',
      '온보딩 정보가 없습니다. id=00000000-0000-0000-0000-000000000000',
      '온보딩 정보가 없어요.',
    ],
  ])('%s는 서버 메시지 대신 화면 문구를 반환한다', (code, message, expected) => {
    const body = { error: { code, message } };
    for (const source of [body, new ApiError({ status: 401, statusText: '' }, body)]) {
      expect(getApiErrorMessage(source, '기본')).toBe(expected);
    }
  });

  it.each(['AUTH-001', 'UNKNOWN'])('화면 문구가 없는 %s는 서버 메시지를 유지한다', (code) => {
    const body = { error: { code, message: '서버 문구' } };
    for (const source of [body, new ApiError({ status: 400, statusText: '' }, body)]) {
      expect(getApiErrorMessage(source, '기본')).toBe('서버 문구');
    }
  });

  it.each([undefined, new TypeError('Failed to fetch'), { error: { code: 'AUTH-003' } }])(
    'API 오류 형식이 아니면 기본 문구를 반환한다 (%s)',
    (error) => {
      expect(getApiErrorMessage(error, '기본')).toBe('기본');
    },
  );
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
