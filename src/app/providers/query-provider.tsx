'use client';

import { useLayoutEffect, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';

import { connectAnalyticsCapture } from './analytics-capture';
import { getQueryClient } from './query-client';

export default function QueryProvider({ children }: { children: ReactNode }) {
  const queryClient = getQueryClient();

  useLayoutEffect(() => connectAnalyticsCapture(queryClient), [queryClient]);
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
