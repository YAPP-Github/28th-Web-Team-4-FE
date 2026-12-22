import type { QueryClient } from '@tanstack/react-query';

import { userQueryKey } from '@/shared/lib/query-keys';
import { authSessionQueryKey } from './auth-session-query';

// 생성 SDK의 쿼리 키는 user 접두어가 없으므로 세션별 응답만 별도로 제거한다.
function removeSessionQueries(client: QueryClient) {
  client.removeQueries({ predicate: (query) => query.meta?.sessionScoped === true });
}

export function clearGuestCache(client: QueryClient) {
  removeSessionQueries(client);
  void client.invalidateQueries({ queryKey: authSessionQueryKey });
}

export function clearUserSession(client: QueryClient) {
  client.setQueryData(authSessionQueryKey, { authenticated: false });
  client.removeQueries({ queryKey: userQueryKey });
  removeSessionQueries(client);
}
