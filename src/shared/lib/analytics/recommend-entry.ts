/** 홈에서 같은 탭의 추천 온보딩으로 이동한 경우만 진입점을 전달한다. */
const KEY = 'analytics:recommend-entry';
const MAX_AGE_MS = 30_000;
export function markRecommendEntry(): void {
  try {
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* 저장소를 사용할 수 없으면 직접 진입으로 처리한다. */
  }
}
export function takeRecommendEntry(): 'home' | 'direct' {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    const time = Number(raw);
    return raw !== null && Date.now() >= time && Date.now() - time < MAX_AGE_MS ? 'home' : 'direct';
  } catch {
    return 'direct';
  }
}
