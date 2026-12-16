/** HTTP 실패를 표현하고 원인 체인에서 API 오류 정보를 조회한다. */
import { z } from 'zod';

import type { ApiDiagnostic } from '@/shared/lib/error-diagnostics';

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

/** 가장 바깥 예외부터 순환 없이 탐색한다. 서버 응답 본문의 cause는 따라가지 않는다. */
function findInErrorCause<T>(
  input: unknown,
  read: (value: object) => T | undefined,
): T | undefined {
  let current = input;
  const seen = new Set<object>();
  while (typeof current === 'object' && current !== null && !seen.has(current)) {
    seen.add(current);
    const result = read(current);
    if (result !== undefined) {
      return result;
    }
    current = current instanceof Error ? current.cause : undefined;
  }
  return undefined;
}

function getApiErrorDetail(error: unknown) {
  return findInErrorCause(error, (source) => {
    const result = apiErrorSchema.safeParse(source);
    return result.success ? result.data.error : undefined;
  });
}

/** 기존 서버 응답 객체와 래핑된 HTTP 오류에서 업무 코드를 찾는다. */
export function getApiErrorCode(error: unknown): string | undefined {
  return getApiErrorDetail(error)?.code;
}

/** 서버 오류 형식에 맞는 메시지만 사용하고 그 외에는 화면별 기본 문구를 반환한다. */
export function getApiErrorMessage(error: unknown, fallback: string): string {
  return getApiErrorDetail(error)?.message ?? fallback;
}

/** 원본 오류의 수명 동안 응답 상태만 연결한다. 네트워크 실패에는 상태가 없다. */
const apiErrors = new WeakMap<object, Pick<ApiDiagnostic, 'status'>>();

/** SDK와 직접 fetch의 예외를 표시한다. 성공 응답 처리 실패와 네트워크 오류의 객체는 유지한다. */
export function markApiClientError(error: unknown, response?: Response): unknown {
  if (response && !response.ok && !(error instanceof Error)) {
    return new ApiError(response, error);
  }
  if (typeof error === 'object' && error !== null) {
    apiErrors.set(error, { status: response?.status });
  }
  return error;
}

/** 직접 전달된 상태와 SDK가 원인에 연결한 실제 응답 상태를 조회한다. */
export function getErrorStatus(error: unknown): number | undefined {
  return findInErrorCause(error, (source) => {
    const status = apiErrors.get(source)?.status;
    if (status !== undefined) {
      return status;
    }
    if ('status' in source && typeof source.status === 'number') {
      return source.status;
    }
    return undefined;
  });
}

/** 상태 없는 SDK 실패도 렌더링 경계에서 중복 보고하지 않도록 구별한다. */
export function isApiClientError(error: unknown): boolean {
  return (
    findInErrorCause(error, (source) =>
      apiErrors.has(source) || source instanceof ApiError ? true : undefined,
    ) ?? false
  );
}
