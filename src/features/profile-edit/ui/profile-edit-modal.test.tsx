import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import type { UserProfileResponse } from '@/shared/api/generated/types.gen';
import { Modal } from '@/shared/ui/modal';

import { ProfileEditModal } from './profile-edit-modal';

const { showToastMock, showWarningToastMock } = vi.hoisted(() => ({
  showToastMock: vi.fn<(options: unknown) => void>(),
  showWarningToastMock: vi.fn<(description: string, options?: unknown) => void>(),
}));

vi.mock('@/shared/ui/toast', () => ({
  showToast: showToastMock,
  showWarningToast: showWarningToastMock,
}));

const LENGTH_ERROR_MESSAGE = '회사명은 50자 이하로 입력해 주세요.';

const PROFILE: UserProfileResponse = {
  nickname: 'YAPP',
  email: 'web4team@example.com',
  companyName: 'YAPP',
  occupation: 'DESIGN',
};

const fetchMock = vi.fn<typeof fetch>();
const onSavedMock = vi.fn<(profile: UserProfileResponse) => void>();

function renderProfileEditModal() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Modal.Root open>
        <ProfileEditModal profile={PROFILE} onSaved={onSavedMock} />
      </Modal.Root>
    </QueryClientProvider>,
  );

  return {
    companyInput: screen.getByRole('textbox', { name: '회사' }),
    saveButton: screen.getByRole('button', { name: '저장하기' }),
  };
}

async function expectSavedCompanyName(companyName: string): Promise<void> {
  await waitFor(() => expect(onSavedMock).toHaveBeenCalledTimes(1));
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/users/me',
    expect.objectContaining({
      method: 'PATCH',
      body: JSON.stringify({ companyName, occupation: 'DESIGN' }),
    }),
  );
}

describe('ProfileEditModal', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(
      Response.json({ success: true, data: PROFILE, error: null, code: null }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the length message without sending a request when the company name exceeds 50 characters', async () => {
    const user = userEvent.setup();
    const { companyInput, saveButton } = renderProfileEditModal();

    await user.clear(companyInput);
    await user.paste('가'.repeat(51));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(saveButton).toBeEnabled();

    await user.click(saveButton);

    expect(screen.getByRole('alert')).toHaveTextContent(LENGTH_ERROR_MESSAGE);
    expect(companyInput).toBeInvalid();
    expect(companyInput).toHaveAccessibleName('회사');
    expect(companyInput).toHaveAccessibleDescription(LENGTH_ERROR_MESSAGE);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(showWarningToastMock).not.toHaveBeenCalled();
  });

  it('clears the message once the name fits and then saves the trimmed value', async () => {
    const user = userEvent.setup();
    const { companyInput } = renderProfileEditModal();

    await user.clear(companyInput);
    await user.paste(`  ${'가'.repeat(52)}`);
    await user.keyboard('{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent(LENGTH_ERROR_MESSAGE);

    await user.keyboard('{Backspace}');
    expect(screen.getByRole('alert')).toHaveTextContent(LENGTH_ERROR_MESSAGE);

    await user.keyboard('{Backspace}');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(companyInput).toBeValid();

    await user.keyboard('{Enter}');

    await expectSavedCompanyName('가'.repeat(50));
  });

  it('saves a company name of exactly 50 characters', async () => {
    const user = userEvent.setup();
    const { companyInput, saveButton } = renderProfileEditModal();

    await user.clear(companyInput);
    await user.paste('가'.repeat(50));
    await user.click(saveButton);

    await expectSavedCompanyName('가'.repeat(50));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps the save button disabled while the company name is empty', async () => {
    const user = userEvent.setup();
    const { companyInput, saveButton } = renderProfileEditModal();

    await user.clear(companyInput);
    expect(saveButton).toBeDisabled();

    await user.type(companyInput, '   ');
    expect(saveButton).toBeDisabled();
  });
});
