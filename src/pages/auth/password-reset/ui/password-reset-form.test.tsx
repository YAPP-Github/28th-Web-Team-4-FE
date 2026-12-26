import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { usePasswordRecoveryStore } from '@/features/auth/password-recovery';
import { resetPassword } from '@/pages/auth/password-reset/api/reset-password';
import { ToastProvider } from '@/shared/ui/toast';

import { PasswordResetForm } from './password-reset-form';

vi.mock('@/pages/auth/password-reset/api/reset-password', () => ({
  resetPassword: vi.fn<typeof resetPassword>(),
}));

const { pushMock, replaceMock } = vi.hoisted(() => ({
  pushMock: vi.fn<(href: string) => void>(),
  replaceMock: vi.fn<(href: string) => void>(),
}));

vi.mock('next/navigation', () => {
  const router = { push: pushMock, replace: replaceMock };
  return { useRouter: () => router };
});

const resetPasswordMock = vi.mocked(resetPassword);

function renderForm(returnTo?: string) {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });

  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <PasswordResetForm returnTo={returnTo} />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

async function submitPasswords(password: string, confirmation: string) {
  const user = userEvent.setup();
  if (password) {
    await user.type(screen.getByLabelText('비밀번호'), password);
  }
  if (confirmation) {
    await user.type(screen.getByLabelText('비밀번호 확인'), confirmation);
  }
  await user.click(screen.getByRole('button', { name: '비밀번호 변경하기' }));
  return user;
}

describe('PasswordResetForm', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    usePasswordRecoveryStore
      .getState()
      .completeVerification({ email: 'member@example.com', resetToken: 'reset-token' });
  });

  it('returns to the first step when opened without a verified code', () => {
    usePasswordRecoveryStore.getState().resetRecovery();

    renderForm('/mypage');

    expect(replaceMock).toHaveBeenCalledWith('/password-recovery?returnTo=%2Fmypage');
    expect(screen.queryByRole('heading', { name: '비밀번호 재설정하기' })).not.toBeInTheDocument();
  });

  it.each([
    ['', '', '비밀번호를 입력해 주세요.'],
    ['Pass1!', 'Pass1!', '비밀번호는 8자 이상 64자 이하로 입력해 주세요.'],
    ['Password', 'Password', '비밀번호는 영어, 숫자, 특수문자를 각각 1개 이상 포함해 주세요.'],
    ['Password1!', 'Password2!', '비밀번호가 일치하지 않아요.'],
  ])('rejects "%s" confirmed with "%s"', async (password, confirmation, message) => {
    renderForm();

    await submitPasswords(password, confirmation);

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(resetPasswordMock).not.toHaveBeenCalled();
  });

  it('clears the mismatch error when the password is corrected to match', async () => {
    renderForm();
    const user = await submitPasswords('Password1', 'Password1!');
    expect(await screen.findByText('비밀번호가 일치하지 않아요.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('비밀번호'), '!');

    await waitFor(() => {
      expect(screen.queryByText('비밀번호가 일치하지 않아요.')).not.toBeInTheDocument();
    });
  });

  it('changes the password, tells the user, and moves to login', async () => {
    resetPasswordMock.mockResolvedValue();
    renderForm('/recommend/onboarding-87');

    await submitPasswords('Password1!', 'Password1!');

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledExactlyOnceWith(
        '/login?returnTo=%2Frecommend%2Fonboarding-87',
      );
    });
    expect(resetPasswordMock).toHaveBeenCalledWith(
      { resetToken: 'reset-token', newPassword: 'Password1!' },
      expect.anything(),
    );
    expect(
      (await screen.findAllByText('비밀번호가 변경됐어요. 새 비밀번호로 로그인해 주세요.')).length,
    ).toBeGreaterThan(0);
    expect(usePasswordRecoveryStore.getState()).toMatchObject({ email: '' });
    expect(usePasswordRecoveryStore.getState().resetToken).toBeUndefined();
  });

  it.each([
    [
      { error: { code: 'AUTH-011', message: '인증 정보가 만료되었습니다.' } },
      '인증 정보가 만료되었습니다.',
    ],
    [new Error('network'), '비밀번호를 변경하는 중 문제가 발생했습니다.'],
  ])('shows an API failure and allows verifying again', async (error, message) => {
    resetPasswordMock.mockRejectedValue(error);
    renderForm();

    const user = await submitPasswords('Password1!', 'Password1!');

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByRole('button', { name: '비밀번호 변경하기' })).toBeEnabled();
    expect(replaceMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: '이메일 인증 다시 하기' }));
    expect(pushMock).toHaveBeenCalledWith('/password-recovery');
  });
});
