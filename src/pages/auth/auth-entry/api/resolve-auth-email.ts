import { AuthError } from '@/features/auth/session/model/auth-error';
import { loginMethods } from '@/shared/api/generated';
import { loginMethodsSchema } from '@/pages/auth/auth-entry/model/auth-entry-schema';

export type AuthMethod = 'LOCAL' | 'GOOGLE';

export async function getAuthEmailMethods(email: string): Promise<AuthMethod[]> {
  const { data: response, response: httpResponse } = await loginMethods({
    body: { email },
    throwOnError: true,
  });
  const result = loginMethodsSchema.safeParse(response?.data);

  if (!result.success) {
    throw new AuthError('INVALID_LOGIN_METHODS_RESPONSE', result.error, httpResponse.status);
  }

  return result.data.methods;
}
