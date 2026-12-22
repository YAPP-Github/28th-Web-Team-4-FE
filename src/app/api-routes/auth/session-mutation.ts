import type { z } from 'zod';

import { extractTokenResponse } from '@/shared/lib/auth/session';
import { writeAuthSession } from '@/app/api-routes/auth/session-cookie';

import {
  forbiddenMutationResponse,
  invalidRequestResponse,
  isTrustedMutation,
  readJson,
  upstreamErrorResponse,
} from './route-utils';

type SessionMutationResult = {
  data?: { data?: unknown };
  error?: unknown;
  response?: Response;
};

type SessionMutationOptions<TBody> = {
  request: Request;
  operation: 'login' | 'google-link' | 'google-signup';
  schema: z.ZodType<TBody>;
  execute: (body: TBody) => Promise<SessionMutationResult>;
};

export async function handleAuthSessionMutation<TBody>({
  request,
  operation,
  schema,
  execute,
}: SessionMutationOptions<TBody>): Promise<Response> {
  if (!isTrustedMutation(request)) {
    return forbiddenMutationResponse();
  }

  const body = schema.safeParse(await readJson(request));

  if (!body.success) {
    return invalidRequestResponse();
  }

  const result = await execute(body.data);

  if (result.error !== undefined) {
    return upstreamErrorResponse(result.error, result.response?.status, operation);
  }

  if (!result.data) {
    return upstreamErrorResponse(null, undefined, operation);
  }

  const tokens = extractTokenResponse(result.data.data);

  if (!tokens) {
    return upstreamErrorResponse(null, undefined, operation);
  }

  await writeAuthSession(tokens);

  return new Response(null, { status: 204 });
}
