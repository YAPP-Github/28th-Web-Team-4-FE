/** 도메인 에러가 API 정보와 원본 예외를 보존하는지 확인한다. */
import {
  ApiError,
  getApiErrorCode,
  getApiErrorMessage,
  getErrorStatus,
} from '@/shared/api/api-error';
import ky from 'ky';
import { http, HttpResponse } from 'msw';
import { server } from '@/shared/api/mocks/server';
import { createOnboardingUploadError, OnboardingError } from './onboarding-error';

it('API 오류의 상태와 업무 코드·메시지를 복사하고 원본 스택을 cause로 보존한다', () => {
  const upstream = new Error('upstream');
  const error = new ApiError(
    { status: 503, statusText: 'Unavailable' },
    { error: { code: 'ONB-007', message: '다시 시도해 주세요.' } },
  );
  error.cause = upstream;
  const result = createOnboardingUploadError(error);
  expect(result.cause).toBe(error);
  expect((result.cause as Error).stack).toBe(error.stack);
  expect((result.cause as Error).cause).toBe(upstream);
  expect(getErrorStatus(result)).toBe(503);
  expect(getApiErrorCode(result)).toBe('ONB-007');
  expect(getApiErrorMessage(result, '기본')).toBe('온보딩 정보가 없어요.');
  expect(JSON.stringify(result)).not.toContain('온보딩 정보가 없어요.');
  expect(JSON.stringify(result)).not.toContain('다시 시도해 주세요.');
});

it('상태가 없는 네트워크 예외도 원본을 유지한다', () => {
  const error = new TypeError('Failed to fetch');
  const result = createOnboardingUploadError(error);
  expect(result.cause).toBe(error);
  expect(getErrorStatus(result)).toBeUndefined();
  expect(getApiErrorCode(result)).toBeUndefined();
});

it('스토리지 업로드의 ky HTTP 오류에서 상태를 복사한다', async () => {
  const url = 'https://upload.example.test/file';
  server.use(http.put(url, () => new HttpResponse(null, { status: 503 })));
  const error: unknown = await ky.put(url, { retry: 0 }).catch((cause: unknown) => cause);
  const result = createOnboardingUploadError(error);
  expect(result.cause).toBe(error);
  expect(getErrorStatus(result)).toBe(503);
});

it('제출 실패의 서버 오류 코드와 원인을 보존한다', () => {
  const original = new ApiError(
    { status: 422, statusText: '' },
    { error: { code: 'ONB-007', message: '다시 시도해 주세요.' } },
  );
  const error = new OnboardingError('submit', original);
  expect(error.cause).toBe(original);
  expect(error.stage).toBe('submit');
  expect(getErrorStatus(error)).toBe(422);
  expect(getApiErrorCode(error)).toBe('ONB-007');
});
