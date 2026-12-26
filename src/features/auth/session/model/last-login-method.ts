'use client';

// 로그아웃 뒤에도 로그인 화면에서 안내할 수 있도록 마지막 로그인 수단을 브라우저에 보관한다.
import { useEffect, useState } from 'react';

const LAST_LOGIN_METHOD_STORAGE_KEY = 'last-login-method';

/** 로그인 화면에서 선택할 수 있는 로그인 수단. */
export type LoginMethod = 'email' | 'google';

/** 저장된 로그인 수단을 읽는다. 값이 없거나 알 수 없는 값이거나 저장소를 쓸 수 없으면 null이다. */
export function readLastLoginMethod(): LoginMethod | null {
  try {
    const value = window.localStorage.getItem(LAST_LOGIN_METHOD_STORAGE_KEY);

    return value === 'email' || value === 'google' ? value : null;
  } catch {
    return null;
  }
}

/** 로그인 수단만 저장한다. 이메일 등 개인정보는 저장하지 않으며 실패해도 예외를 던지지 않는다. */
export function recordLastLoginMethod(method: LoginMethod): void {
  try {
    window.localStorage.setItem(LAST_LOGIN_METHOD_STORAGE_KEY, method);
  } catch {
    // 안내용 부가 정보이므로 저장소 접근 실패가 로그인 완료를 막지 않는다.
  }
}

/** 저장된 로그인 수단을 지운다. 실패해도 예외를 던지지 않는다. */
export function clearLastLoginMethod(): void {
  try {
    window.localStorage.removeItem(LAST_LOGIN_METHOD_STORAGE_KEY);
  } catch {
    // 저장소 접근 실패가 탈퇴 완료를 막지 않는다.
  }
}

/**
 * 화면에 진입한 시점의 마지막 로그인 수단을 반환한다. 서버 렌더와 hydration 중에는 null이다.
 * 로그인 성공 직후 이동을 기다리는 동안 안내가 바뀌지 않도록 이후의 저장은 반영하지 않는다.
 */
export function useLastLoginMethod(): LoginMethod | null {
  const [lastLoginMethod, setLastLoginMethod] = useState<LoginMethod | null>(null);

  useEffect(() => {
    setLastLoginMethod(readLastLoginMethod());
  }, []);

  return lastLoginMethod;
}
