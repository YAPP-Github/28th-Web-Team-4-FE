/** 로그인·인증·새 비밀번호 화면 사이의 비밀번호 찾기 상태를 메모리에서만 공유한다. */
import { create } from 'zustand';

type PasswordRecovery = {
  email: string;
  resetToken?: string;
};

type PasswordRecoveryStore = PasswordRecovery & {
  startRecovery: (email: string) => void;
  completeVerification: (verified: Required<PasswordRecovery>) => void;
  resetRecovery: () => void;
};

const initialPasswordRecovery: PasswordRecovery = { email: '', resetToken: undefined };

/**
 * 이메일과 재설정 토큰은 민감 정보이므로 저장소(persist)나 URL에 남기지 않는다.
 * 새로고침하면 초기화되어 첫 단계부터 다시 진행한다.
 */
export const usePasswordRecoveryStore = create<PasswordRecoveryStore>()((set) => ({
  ...initialPasswordRecovery,
  startRecovery: (email) => set({ email, resetToken: undefined }),
  completeVerification: ({ email, resetToken }) => set({ email, resetToken }),
  resetRecovery: () => set(initialPasswordRecovery),
}));
