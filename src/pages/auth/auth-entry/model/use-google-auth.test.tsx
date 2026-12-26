import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';

import { useSignupDraftStore } from '@/features/auth/signup-flow';
import { authenticateGoogle } from '@/pages/auth/auth-entry/api/authenticate-google';

import { useGoogleAuth } from './use-google-auth';

const trackMock = vi.hoisted(() =>
  vi.fn<(event: string, properties: Record<string, unknown>) => void>(),
);
vi.mock('@/shared/lib/analytics/track-client', () => ({ trackClientEvent: trackMock }));

const pushMock = vi.fn<(href: string) => void>();
const replaceMock = vi.fn<(href: string) => void>();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
}));
vi.mock('@/pages/auth/auth-entry/api/authenticate-google', () => ({
  authenticateGoogle: vi.fn<typeof authenticateGoogle>(),
}));

const authenticateGoogleMock = vi.mocked(authenticateGoogle);
const initialStore = useSignupDraftStore.getState();

describe('useGoogleAuth', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    useSignupDraftStore.setState(initialStore, true);
  });

  it('starts a Google draft and moves a new account to the name step', async () => {
    authenticateGoogleMock.mockResolvedValue({
      type: 'signup',
      email: 'google@example.com',
      nickname: '구글 사용자',
      signupToken: 'one-time-token',
    });
    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useGoogleAuth(), { wrapper });

    act(() => result.current.mutate('google-id-token'));

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith('/signup/name'));
    expect(localStorage.getItem('last-login-method')).toBeNull();
    expect(useSignupDraftStore.getState()).toMatchObject({
      identity: {
        method: 'google',
        email: 'google@example.com',
        signupToken: 'one-time-token',
      },
      nickname: '구글 사용자',
    });
  });

  it('keeps the requested page in a new Google signup draft', async () => {
    authenticateGoogleMock.mockResolvedValue({
      type: 'signup',
      email: 'google@example.com',
      nickname: '구글 사용자',
      signupToken: 'one-time-token',
    });
    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useGoogleAuth({ returnTo: '/recommend/onboarding-87' }), {
      wrapper,
    });

    act(() => result.current.mutate('google-id-token'));

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith('/signup/name'));
    expect(useSignupDraftStore.getState()).toMatchObject({
      returnTo: '/recommend/onboarding-87',
    });
  });

  it('exposes a link requirement without routing or treating it as an error', async () => {
    authenticateGoogleMock.mockResolvedValue({
      type: 'link',
      email: 'member@example.com',
    });
    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useGoogleAuth(), { wrapper });

    act(() => result.current.mutate('google-id-token'));

    await waitFor(() =>
      expect(result.current.data).toEqual({
        type: 'link',
        email: 'member@example.com',
      }),
    );
    expect(result.current.error).toBeNull();
    expect(pushMock).not.toHaveBeenCalled();
    expect(replaceMock).not.toHaveBeenCalled();
    expect(trackMock).not.toHaveBeenCalled();
    expect(localStorage.getItem('last-login-method')).toBeNull();
  });

  it('returns an existing Google account to the requested page after login', async () => {
    authenticateGoogleMock.mockResolvedValue({ type: 'login' });
    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useGoogleAuth({ returnTo: '/recommend/onboarding-87' }), {
      wrapper,
    });

    act(() => result.current.mutate('google-id-token'));

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/recommend/onboarding-87'));
    expect(trackMock).toHaveBeenCalledWith('login', { method: 'google' });
    expect(localStorage.getItem('last-login-method')).toBe('google');
  });

  it('does not record the login method when Google login fails', async () => {
    authenticateGoogleMock.mockRejectedValue(new Error('login failed'));
    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useGoogleAuth(), { wrapper });

    act(() => result.current.mutate('google-id-token'));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(localStorage.getItem('last-login-method')).toBeNull();
  });
});
