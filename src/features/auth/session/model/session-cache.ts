import type { QueryClient } from '@tanstack/react-query';

import { userQueryKey } from '@/shared/lib/query-keys';
import { authSessionQueryKey } from './auth-session-query';
import { recordLastLoginMethod, type LoginMethod } from './last-login-method';

// 생성 SDK의 쿼리 키는 user 접두어가 없으므로 세션별 응답만 별도로 제거한다.
function removeSessionQueries(client: QueryClient) {
  client.removeQueries({ predicate: (query) => query.meta?.sessionScoped === true });
}

/** 로그인(가입 완료 포함)에 성공한 직후 호출한다. 사용한 수단을 기록하고 세션을 다시 조회한다. */
export function refreshSessionAfterLogin(client: QueryClient, method: LoginMethod) {
  recordLastLoginMethod(method);
  void client.resetQueries({ queryKey: authSessionQueryKey });
}

export function clearUserSession(client: QueryClient) {
  client.setQueryData(authSessionQueryKey, { authenticated: false });
  client.removeQueries({ queryKey: userQueryKey });
  removeSessionQueries(client);
}
