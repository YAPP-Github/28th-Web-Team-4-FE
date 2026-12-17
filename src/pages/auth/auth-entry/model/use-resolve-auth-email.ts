import { useMutation } from '@tanstack/react-query';

import { getAuthEmailMethods } from '@/pages/auth/auth-entry/api/resolve-auth-email';

export type AuthEmailResolution =
  | { type: 'login'; email: string }
  | { type: 'google'; email: string }
  | { type: 'signup'; email: string };

export function useResolveAuthEmail() {
  return useMutation({
    mutationFn: async (email: string): Promise<AuthEmailResolution> => {
      const methods = await getAuthEmailMethods(email);

      if (methods.includes('LOCAL')) {
        return { type: 'login', email };
      }

      if (methods.includes('GOOGLE')) {
        return { type: 'google', email };
      }

      return { type: 'signup', email };
    },
  });
}
