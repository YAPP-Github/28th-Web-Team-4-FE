/** 인증과 백엔드 프록시의 요청 검증 및 오류 응답을 처리한다. */
import { z } from 'zod';

import { ApiError } from '@/shared/api/api-error';
import { registerApiErrorInterceptor } from '@/shared/api/api-error-interceptor';
import { captureException } from '@/shared/lib/sentry/error-reporting';

// Route Handler 번들의 SDK는 브라우저와 다른 인스턴스를 사용한다.
registerApiErrorInterceptor();

const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    fieldErrors: z.array(z.unknown()).optional(),
  }),
});

export function isTrustedMutation(request: Request): boolean {
  const origin = request.headers.get('origin');
  const fetchSite = request.headers.get('sec-fetch-site');
  const allowedOrigins = new Set(
    (process.env.BFF_ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
  );

  if (origin && !allowedOrigins.has(origin)) {
    return false;
  }

  return fetchSite === 'same-origin' || fetchSite === 'none';
}

export function forbiddenMutationResponse(): Response {
  return Response.json(
    {
      success: false,
      error: {
        code: 'BFF-001',
        message: '허용되지 않은 요청 출처입니다.',
        fieldErrors: [],
      },
    },
    { status: 403 },
  );
}

export function invalidRequestResponse(): Response {
  return Response.json(
    {
      success: false,
      error: {
        code: 'C-001',
        message: '요청 형식이 올바르지 않습니다.',
        fieldErrors: [],
      },
    },
    { status: 400 },
  );
}

/** 서버가 보낸 오류 본문만 검증해 전달하고 SDK 예외 자체는 직렬화하지 않는다. */
export function upstreamErrorResponse(
  error: unknown,
  status = error instanceof ApiError ? error.status : 502,
  operation = 'upstream-error-response',
): Response {
  if (status >= 500) {
    captureException(error, {
      feature: 'auth-bff',
      'http.status_code': status,
      operation,
    });
  }

  const body = error instanceof ApiError ? error.body : error;
  const result = apiErrorSchema.safeParse(body);

  if (result.success) {
    return Response.json(body, { status });
  }

  return Response.json(
    {
      success: false,
      error: {
        code: 'BFF-002',
        message: '인증 서버 요청 중 문제가 발생했습니다.',
        fieldErrors: [],
      },
    },
    { status },
  );
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
