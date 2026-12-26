import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';

import { withdrawAuthAccount } from '@/features/auth/session/api/auth-session';

import { useWithdraw } from './use-withdraw';

const replaceMock = vi.fn<(href: string) => void>();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock, refresh: vi.fn<() => void>() }),
}));
vi.mock('@/features/auth/session/api/auth-session', () => ({
  getAuthSession: vi.fn<() => Promise<unknown>>(),
  withdrawAuthAccount: vi.fn<() => Promise<void>>(),
}));

const withdrawAuthAccountMock = vi.mocked(withdrawAuthAccount);

function renderUseWithdraw() {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  return renderHook(() => useWithdraw(), { wrapper });
}

describe('useWithdraw', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('last-login-method', 'google');
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('clears the last login method after withdrawal', async () => {
    withdrawAuthAccountMock.mockResolvedValue();
    const { result } = renderUseWithdraw();

    act(() => result.current.withdraw());

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/login'));
    expect(localStorage.getItem('last-login-method')).toBeNull();
  });

  it('keeps the last login method when withdrawal fails', async () => {
    withdrawAuthAccountMock.mockRejectedValue(new Error('withdraw failed'));
    const { result } = renderUseWithdraw();

    act(() => result.current.withdraw());

    await waitFor(() => expect(result.current.errorMessage).toBeDefined());
    expect(localStorage.getItem('last-login-method')).toBe('google');
  });
});
