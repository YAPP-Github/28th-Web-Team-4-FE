/** 서버 요청별·브라우저 공용 QueryClient를 구성한다. */
import {
  defaultShouldDehydrateQuery,
  environmentManager,
  MutationCache,
  QueryCache,
  QueryClient,
} from '@tanstack/react-query';

import { registerApiErrorInterceptor } from '@/shared/api/api-error-interceptor';
import { captureQueryError } from '@/shared/lib/sentry/error-reporting';

function makeQueryClient() {
  // 서버 사전 조회도 해당 번들의 SDK에 오류 계약을 등록한다.
  registerApiErrorInterceptor();
  return new QueryClient({
    mutationCache: new MutationCache({
      onError: (error) => captureQueryError(error, 'mutation'),
    }),
    queryCache: new QueryCache({
      onError: (error) => captureQueryError(error, 'query'),
    }),
    defaultOptions: {
      queries: {
        retry: false,
        // With SSR, we usually want to set some default staleTime
        // above 0 to avoid refetching immediately on the client
        staleTime: 60 * 1000,
      },
      dehydrate: {
        // include pending queries in dehydration
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) || query.state.status === 'pending',
        shouldRedactErrors: (_error) => {
          // Do not catch Next.js server errors because Next.js uses them to detect dynamic pages.
          return false;
        },
      },
    },
  });
}

let browserQueryClient: QueryClient | undefined;

export function getQueryClient() {
  if (environmentManager.isServer()) {
    // Server: always make a new query client
    return makeQueryClient();
  }

  // Browser: make a new query client if we don't already have one.
  browserQueryClient ??= makeQueryClient();
  return browserQueryClient;
}
