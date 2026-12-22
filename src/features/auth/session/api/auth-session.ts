import { z } from 'zod';
import { AuthError } from '@/features/auth/session/model/auth-error';

import { ensureResponseOk, parseJsonResponse } from '@/shared/api/response';

const authSessionStateSchema = z.discriminatedUnion('authenticated', [
  z.object({ authenticated: z.literal(false) }),
  z.object({
    authenticated: z.literal(true),
    accessTokenExpiresAt: z.number().int().positive(),
  }),
]);

export type AuthSessionState = z.infer<typeof authSessionStateSchema>;

export async function getAuthSession(): Promise<AuthSessionState> {
  const response = await fetch('/api/auth/session', {
    cache: 'no-store',
    credentials: 'same-origin',
  });

  const result = authSessionStateSchema.safeParse(await parseJsonResponse<unknown>(response));
  if (!result.success) {
    throw new AuthError('INVALID_SESSION_RESPONSE', result.error, response.status);
  }
  return result.data;
}

export async function refreshAuthSession(): Promise<void> {
  const response = await fetch('/api/auth/refresh', {
    method: 'POST',
    credentials: 'same-origin',
  });

  await ensureResponseOk(response);
}

export async function logoutAuthSession(signal?: AbortSignal): Promise<void> {
  const response = await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
    ...(signal ? { signal } : {}),
  });

  await ensureResponseOk(response);
}

export async function withdrawAuthAccount(): Promise<void> {
  const response = await fetch('/api/auth/withdraw', {
    method: 'POST',
    credentials: 'same-origin',
  });

  await ensureResponseOk(response);
}
