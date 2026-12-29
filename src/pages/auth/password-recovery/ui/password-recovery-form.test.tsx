import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { usePasswordRecoveryStore } from '@/features/auth/password-recovery';
import {
  sendPasswordResetCode,
  verifyPasswordResetCode,
} from '@/pages/auth/password-recovery/api/password-reset-code';

import { PasswordRecoveryForm } from './password-recovery-form';

vi.mock('@/pages/auth/password-recovery/api/password-reset-code', () => ({
  sendPasswordResetCode: vi.fn<typeof sendPasswordResetCode>(),
  verifyPasswordResetCode: vi.fn<typeof verifyPasswordResetCode>(),
}));

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn<(href: string) => void>() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}));

const sendMock = vi.mocked(sendPasswordResetCode);
const verifyMock = vi.mocked(verifyPasswordResetCode);
const EMAIL = 'member@example.com';
const SENT_MESSAGE = '입력하신 이메일로 인증번호를 발송했어요.';

function renderForm(returnTo?: string) {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });

  return render(
    <QueryClientProvider client={queryClient}>
      <PasswordRecoveryForm returnTo={returnTo} />
    </QueryClientProvider>,
  );
}

async function renderCodeStep(returnTo?: string) {
  const user = userEvent.setup();
  usePasswordRecoveryStore.getState().startRecovery(EMAIL);
  renderForm(returnTo);
  await user.click(screen.getByRole('button', { name: '인증코드 받기' }));
  await screen.findByText(SENT_MESSAGE);
  return user;
}

describe('PasswordRecoveryForm', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    usePasswordRecoveryStore.getState().resetRecovery();
    sendMock.mockResolvedValue();
    verifyMock.mockResolvedValue({ resetToken: 'reset-token' });
  });

  it('prefills the email from login and sends a code', async () => {
    await renderCodeStep();

    expect(sendMock).toHaveBeenCalledWith(EMAIL, expect.anything());
    expect(screen.getByRole('textbox', { name: '이메일' })).toHaveValue(EMAIL);
    expect(screen.getByRole('textbox', { name: '인증 코드' })).toHaveValue('');
    expect(screen.getByRole('button', { name: '확인' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '비밀번호 찾기' })).toBeEnabled();
  });

  it.each([
    ['', '이메일을 입력해 주세요.'],
    ['invalid-email', '이메일 형식을 확인해 주세요.'],
  ])('does not send a code to an invalid email: "%s"', async (email, message) => {
    const user = userEvent.setup();
    renderForm();
    if (email) {
      await user.type(screen.getByRole('textbox', { name: '이메일' }), email);
    }

    await user.click(screen.getByRole('button', { name: '인증코드 받기' }));

    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it.each([
    [
      { error: { code: 'AUTH-008', message: '잠시 후 다시 시도해 주세요.' } },
      '잠시 후 다시 시도해 주세요.',
    ],
    [new Error('network'), '인증 코드를 보내는 중 문제가 발생했습니다.'],
  ])('shows a send failure and stays on the email step', async (error, message) => {
    const user = userEvent.setup();
    sendMock.mockRejectedValue(error);
    usePasswordRecoveryStore.getState().startRecovery(EMAIL);
    renderForm();

    await user.click(screen.getByRole('button', { name: '인증코드 받기' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByRole('textbox', { name: '인증 코드' })).not.toBeInTheDocument();
  });

  it('resends the code and clears the previous input', async () => {
    const user = await renderCodeStep();
    await user.type(screen.getByRole('textbox', { name: '인증 코드' }), '111111');

    await user.click(screen.getByRole('button', { name: '인증 코드 다시 받기' }));

    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: '인증 코드' })).toHaveValue('');
    });
    expect(sendMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText(SENT_MESSAGE)).toBeInTheDocument();
  });

  it('keeps the code step when resending fails', async () => {
    const user = await renderCodeStep();
    sendMock.mockRejectedValue(new Error('network'));

    await user.click(screen.getByRole('button', { name: '인증 코드 다시 받기' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '인증 코드를 보내는 중 문제가 발생했습니다.',
    );
    expect(screen.getByRole('textbox', { name: '인증 코드' })).toBeInTheDocument();
  });

  it.each([
    ['', '인증 코드를 입력해 주세요.'],
    ['12345', '인증 코드는 6자리 숫자로 입력해 주세요.'],
  ])('shows the code error when continuing with "%s"', async (code, message) => {
    const user = await renderCodeStep();
    if (code) {
      await user.type(screen.getByRole('textbox', { name: '인증 코드' }), code);
    }

    await user.click(screen.getByRole('button', { name: '비밀번호 찾기' }));

    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(verifyMock).not.toHaveBeenCalled();
    expect(pushMock).not.toHaveBeenCalled();
  });

  it.each(['확인', '비밀번호 찾기'])(
    'shows the invalid or expired code error from the %s button',
    async (name) => {
      const user = await renderCodeStep();
      verifyMock.mockRejectedValue({ error: { code: 'AUTH-007', message: '서버 문구' } });
      await user.type(screen.getByRole('textbox', { name: '인증 코드' }), '947604');

      await user.click(screen.getByRole('button', { name }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        '인증 코드가 올바르지 않거나 만료되었어요. 다시 확인해 주세요.',
      );
      expect(pushMock).not.toHaveBeenCalled();
    },
  );

  it('shows a fallback when verification fails unexpectedly', async () => {
    const user = await renderCodeStep();
    verifyMock.mockRejectedValue(new Error('network'));
    await user.type(screen.getByRole('textbox', { name: '인증 코드' }), '123456');

    await user.click(screen.getByRole('button', { name: '확인' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '인증 코드를 확인하는 중 문제가 발생했습니다.',
    );
  });

  it('verifies the code and continues without exposing recovery data', async () => {
    const user = await renderCodeStep('/recommend/onboarding-87');
    await user.type(screen.getByRole('textbox', { name: '인증 코드' }), '123456');
    await user.click(screen.getByRole('button', { name: '확인' }));

    expect(await screen.findByText('인증이 완료됐어요.')).toBeInTheDocument();
    expect(verifyMock).toHaveBeenCalledWith({ email: EMAIL, code: '123456' }, expect.anything());
    expect(pushMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: '비밀번호 찾기' }));

    expect(pushMock).toHaveBeenCalledExactlyOnceWith(
      '/password-recovery/reset?returnTo=%2Frecommend%2Fonboarding-87',
    );
    expect(usePasswordRecoveryStore.getState()).toMatchObject({
      email: EMAIL,
      resetToken: 'reset-token',
    });
    expect(sessionStorage).toHaveLength(0);
    expect(localStorage).toHaveLength(0);
  });

  it('discards the verification when the email changes', async () => {
    const user = await renderCodeStep();
    await user.type(screen.getByRole('textbox', { name: '인증 코드' }), '123456');
    await user.click(screen.getByRole('button', { name: '확인' }));
    await screen.findByText('인증이 완료됐어요.');

    await user.type(screen.getByRole('textbox', { name: '이메일' }), 'm');

    expect(screen.queryByText(SENT_MESSAGE)).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: '인증 코드' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '인증코드 받기' })).toBeEnabled();
    expect(usePasswordRecoveryStore.getState().resetToken).toBeUndefined();
  });

  it('returns to login with the return path', async () => {
    const user = userEvent.setup();
    renderForm('/mypage');

    await user.click(screen.getByRole('button', { name: '로그인으로 돌아가기' }));

    expect(pushMock).toHaveBeenCalledWith('/login?returnTo=%2Fmypage');
  });
});
