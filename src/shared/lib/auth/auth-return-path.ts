/** 인증을 마친 뒤 돌아갈 앱 내부 경로를 검증하고 인증 화면 사이에 전달한다. */

/** 외부 주소로 이동하지 않도록 앱 내부 경로만 허용하고, 그 외에는 홈을 반환한다. */
export function resolveAuthReturnPath(value: string | string[] | undefined): string {
  const returnPath = Array.isArray(value) ? value[0] : value;

  if (!returnPath || !returnPath.startsWith('/') || returnPath.startsWith('//')) {
    return '/';
  }

  return returnPath;
}

/** 검증된 복귀 경로를 인증 화면 주소에 붙인다. 기본값인 홈은 생략한다. */
export function withAuthReturnPath(pathname: string, returnTo: string): string {
  return returnTo === '/' ? pathname : `${pathname}?returnTo=${encodeURIComponent(returnTo)}`;
}
