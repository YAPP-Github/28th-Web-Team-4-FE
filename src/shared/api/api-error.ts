/** HTTP 실패를 표현하고 직접 전달된 오류에서 API 정보를 조회한다. */
import { z } from 'zod';

import { API_ERROR_MESSAGES } from './api-error-messages';

const apiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

/** 실패한 HTTP 응답의 상태와 본문만 보관한다. 본문은 화면 처리용이며 로그에 포함하지 않는다. */
export class ApiError extends Error {
  readonly status: number;
  readonly statusText: string;
  readonly #body: unknown;

  constructor(response: Pick<Response, 'status' | 'statusText'>, body: unknown) {
    super(`HTTP ${response.status} ${response.statusText}`.trim());
    this.name = 'ApiError';
    this.status = response.status;
    this.statusText = response.statusText;
    this.#body = body;
  }

  get body(): unknown {
    return this.#body;
  }

  get error(): unknown {
    const body = this.#body;
    return body !== null && typeof body === 'object' && 'error' in body ? body.error : undefined;
  }
}

function getApiErrorDetail(error: unknown) {
  const result = apiErrorSchema.safeParse(error);
  return result.success ? result.data.error : undefined;
}

/** 서버 응답 객체 또는 직접 전달된 API 오류에서 업무 코드를 찾는다. */
export function getApiErrorCode(error: unknown): string | undefined {
  return getApiErrorDetail(error)?.code;
}

/** 코드별 화면 문구, 서버 메시지, 화면별 기본 문구 순으로 반환한다. */
export function getApiErrorMessage(error: unknown, fallback: string): string {
  const detail = getApiErrorDetail(error);
  return detail ? (API_ERROR_MESSAGES.get(detail.code) ?? detail.message) : fallback;
}

/** 생성 SDK의 url은 경로 변수와 쿼리를 적용하기 전의 템플릿이다. */
type ApiErrorInfo = { status?: number; method?: string; endpoint?: string };
const apiErrors = new WeakMap<object, ApiErrorInfo>();

/** HTTP 실패만 ApiError로 변환한다. 파싱·네트워크 오류는 원래 스택을 유지한다. */
export function markApiClientError(
  error: unknown,
  response?: Response,
  options?: { method?: string; url: string },
): unknown {
  const failure =
    response && !response.ok && !(error instanceof Error) ? new ApiError(response, error) : error;
  if (typeof failure === 'object' && failure !== null) {
    apiErrors.set(failure, {
      status: response?.status,
      method: options?.method,
      endpoint: options?.url,
    });
  }
  return failure;
}

export function getApiErrorInfo(error: unknown): ApiErrorInfo | undefined {
  return typeof error === 'object' && error !== null ? apiErrors.get(error) : undefined;
}

/** 직접 전달된 상태와 SDK가 원인에 연결한 실제 응답 상태를 조회한다. */
export function getErrorStatus(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  return (
    apiErrors.get(error)?.status ??
    ('status' in error && typeof error.status === 'number' ? error.status : undefined)
  );
}
