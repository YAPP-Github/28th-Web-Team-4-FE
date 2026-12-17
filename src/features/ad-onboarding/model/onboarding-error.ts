/** 온보딩 작업 오류에 원래 API 정보와 예외를 보존한다. */
import { isHTTPError } from 'ky';
import { getApiErrorCode, getApiErrorMessage, getErrorStatus } from '@/shared/api/api-error';

/** 업로드 실패에서 화면 복구와 진단에 필요한 정보만 노출한다. */
export class OnboardingUploadError extends Error {
  readonly domain = 'recommend-onboarding';
  readonly operation = 'performance-file-upload';
  readonly code = 'UPLOAD_FAILED';
  readonly stage = 'upload';
  readonly status: number | undefined;
  readonly #apiError: { code: string; message: string } | undefined;

  constructor(error: unknown) {
    super('성과 파일 업로드에 실패했어요. 다시 시도해 주세요.', { cause: error });
    this.name = 'OnboardingUploadError';
    this.status = getErrorStatus(error) ?? (isHTTPError(error) ? error.response.status : undefined);
    const code = getApiErrorCode(error);
    this.#apiError =
      code === undefined ? undefined : { code, message: getApiErrorMessage(error, '') };
  }

  get error(): { code: string; message: string } | undefined {
    return this.#apiError;
  }
}

/** 원본 오류를 cause로 연결하고 API 정보를 새 오류에 복사한다. */
export function createOnboardingUploadError(error: unknown): OnboardingUploadError {
  return new OnboardingUploadError(error);
}

export type OnboardingFailureStage = 'file_read' | 'presign' | 'upload' | 'submit';

export class OnboardingError extends Error {
  readonly domain = 'recommend-onboarding';
  readonly operation = 'submit';
  readonly code: string;
  readonly stage: OnboardingFailureStage;
  readonly status: number | undefined;
  readonly #apiError: { code: string; message: string } | undefined;

  constructor(
    stage: OnboardingFailureStage,
    error: unknown,
    code = 'REQUEST_FAILED',
    status?: number,
  ) {
    super(error instanceof Error ? error.message : '온보딩 제출에 실패했어요.', { cause: error });
    this.name = 'OnboardingError';
    this.code = code;
    this.stage = stage;
    this.status = status ?? getErrorStatus(error);
    const apiCode = getApiErrorCode(error);
    this.#apiError = apiCode
      ? { code: apiCode, message: getApiErrorMessage(error, '') }
      : undefined;
  }

  get error() {
    return this.#apiError;
  }
}
